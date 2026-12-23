import { RESERVED_MENTION_TOKENS } from "~/apps/shared/chat/mention-tokens";
import { displayName, nameSearchValues } from '~/apps/shared/user-name';
import type { ClubMentionContext } from "./types";
import type { ChatMentionSuggestion } from "./mention-format";


type MentionSource = {
  canMentionEveryone: ClubMentionContext["canMentionEveryone"];
  tags: ReadonlyArray<Pick<ClubMentionContext["tags"][number], "slug" | "name">>;
  groups: ReadonlyArray<Pick<ClubMentionContext["groups"][number], "token" | "label" | "detail">>;
  members: ReadonlyArray<
    Pick<ClubMentionContext["members"][number], "uniqueId" | "firstName" | "lastName" | "preferredName">
  >;
};

export function buildChatMentionSuggestions(
  context: MentionSource | null | undefined,
): ChatMentionSuggestion[] {
  if (!context) return [];

  const builtIns: ChatMentionSuggestion[] = [
    ...(context.canMentionEveryone
      ? [
          {
            token: "all",
            label: "Everyone in this channel",
            displayText: "@all",
            detail: "Everyone in this channel",
          },
        ]
      : []),
    {
      token: "sponsors",
      label: "Club sponsors",
      displayText: "@sponsors",
      detail: "Club sponsors",
    },
  ];
  const groups = context.groups.map((group) => ({
    token: group.token,
    label: group.label,
    displayText: `@${group.label}`,
    detail: group.detail,
  }));
  const tags = context.tags
    .filter((tag) => !RESERVED_MENTION_TOKENS.has(tag.slug.toLowerCase()))
    .map((tag) => ({
      token: tag.slug,
      label: tag.name,
      displayText: `@${tag.name}`,
      detail: "Group",
    }));
  const people = context.members.map((person) => {
    const name =
      displayName(person) || "Member";
    return {
      token: person.uniqueId,
      label: name,
      searchNames: nameSearchValues(person),
      displayText: `@${name}`,
    };
  });

  return [...builtIns, ...groups, ...tags, ...people];
}
