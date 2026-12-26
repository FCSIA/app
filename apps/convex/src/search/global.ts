import { clubSummary, userSummary } from "../summaries";
import { isAdmin } from "../../../shared/roles";
import { v } from "convex/values";
import { query, type QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import {
  clubChannelVisibilityValidator,
  type ClubChannelVisibility,
} from "../validators";
import { getMaybeCurrentAppUser } from "../../lib/currentUser";
import { getChannelViewerContext } from "../clubs/access";
import { getChannelAccessForChannels } from "../clubs/channelAccess";

const MAX_PEOPLE_RESULTS = 12;
const MAX_CHANNEL_RESULTS = 18;
const MAX_CLUBS_TO_SCAN = 36;
const MAX_CHANNELS_PER_CLUB = 40;

const personResultValidator = v.object({
  _id: v.id("users"),
  firstName: v.string(),
  lastName: v.string(),
  preferredName: v.optional(v.string()),
  avatarUrl: v.union(v.string(), v.null()),
  isDeveloper: v.optional(v.boolean()),
});

const channelResultValidator = v.object({
  _id: v.id("clubChannels"),
  name: v.string(),
  visibility: clubChannelVisibilityValidator,
  club: v.object({
    _id: v.id("clubs"),
    name: v.string(),
  }),
});

function matchesSearch(value: string, search: string) {
  const normalized = value.toLocaleLowerCase();
  return search.split(/\s+/).every((term) => normalized.includes(term));
}

async function getSearchableClubs(
  ctx: QueryCtx,
  user: Doc<"users">,
) {
  if (isAdmin(user)) {
    return await ctx.db
      .query("clubs")
      .withIndex("by_isActive_and_name", (q) => q.eq("isActive", true))
      .take(MAX_CLUBS_TO_SCAN);
  }

  const [memberships, sponsorships] = await Promise.all([
    ctx.db
      .query("clubMembers")
      .withIndex("by_userId_and_joinedAt", (q) => q.eq("userId", user._id))
      .take(MAX_CLUBS_TO_SCAN),
    ctx.db
      .query("clubSponsors")
      .withIndex("by_userId_and_clubId", (q) => q.eq("userId", user._id))
      .take(MAX_CLUBS_TO_SCAN),
  ]);
  const clubIds = Array.from(
    new Set<Id<"clubs">>([
      ...memberships.map((membership) => membership.clubId),
      ...sponsorships.map((sponsorship) => sponsorship.clubId),
    ]),
  ).slice(0, MAX_CLUBS_TO_SCAN);
  const clubs = await Promise.all(clubIds.map((clubId) => ctx.db.get(clubId)));
  return clubs.filter(
    (club): club is Doc<"clubs"> => !!club?.isActive,
  );
}

export const palette = query({
  args: { search: v.string() },
  returns: v.object({
    people: v.array(personResultValidator),
    channels: v.array(channelResultValidator),
  }),
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    const search = args.search.trim().toLocaleLowerCase().slice(0, 80);
    if (!user || search.length < 2) return { people: [], channels: [] };

    const [peopleRows, clubs] = await Promise.all([
      ctx.db
        .query("users")
        .withSearchIndex("search_users", (q) => q.search("searchText", search))
        .take(MAX_PEOPLE_RESULTS * 3),
      getSearchableClubs(ctx, user),
    ]);

    const people = peopleRows
      .filter((person) => person.isActive && person._id !== user._id && (!user.isStudent || (person.isStudent && person.gradeLevel === user.gradeLevel)))
      .slice(0, MAX_PEOPLE_RESULTS)
      .map((person) => ({
        ...userSummary(person, "isDeveloper"),
        avatarUrl: person.avatarUrl ?? null,
      }));

    const channels: Array<{
      _id: Id<"clubChannels">;
      name: string;
      visibility: ClubChannelVisibility;
      club: { _id: Id<"clubs">; name: string };
    }> = [];

    for (const club of clubs) {
      if (channels.length >= MAX_CHANNEL_RESULTS) break;
      const context = await getChannelViewerContext(ctx, club, user);
      if (!context.canAccessWorkspace) continue;
      const channelRows = await ctx.db
        .query("clubChannels")
        .withIndex("by_clubId_and_visibility", (q) => q.eq("clubId", club._id))
        .take(MAX_CHANNELS_PER_CLUB);

      const matchingChannels = channelRows.filter((channel) =>
        matchesSearch(
          `${channel.name} ${club.name}`,
          search,
        ),
      );
      const accessByChannelId = await getChannelAccessForChannels(
        ctx,
        matchingChannels,
        context,
        user._id,
      );

      for (const channel of matchingChannels) {
        if (channels.length >= MAX_CHANNEL_RESULTS) break;
        if (!accessByChannelId.get(channel._id)?.canView) continue;
        channels.push({
          _id: channel._id,
          name: channel.name,
          visibility: channel.visibility,
          club: clubSummary(club),
        });
      }
    }

    return {
      people,
      channels: channels.sort((left, right) =>
        `${left.club.name} ${left.name}`.localeCompare(
          `${right.club.name} ${right.name}`,
        ),
      ),
    };
  },
});
