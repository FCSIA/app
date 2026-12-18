import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { nameSearchValues } from "../../../shared/user-name";

// Convex indexes words. Encode overlapping substrings as single alphanumeric
// words so even punctuation and spaces round-trip through the tokenizer.
// Use JS code units to match the roster's toLowerCase().includes() predicate.
function token(text: string, start: number, size: number) {
  let word = "g" + size;
  for (let i = start; i < start + size; i++) {
    word += text.charCodeAt(i).toString(16).padStart(4, "0");
  }
  return word;
}

// Longer fragments avoid huge candidate sets for common prefixes. Numeric
// IDs often share a prefix, so use the digits at the end when available.
export function rosterSearchToken(value: string) {
  const text = value.toLowerCase();
  if (text.length < 3) return undefined;
  const size = text.length >= 6 ? 6 : 3;
  return token(text, /\d$/.test(text) ? text.length - size : 0, size);
}

type SearchUser = Pick<Doc<"users">,
  "_id" | "rosterSearchId" | "searchText" | "uniqueId" | "email" |
  "firstName" | "lastName" | "preferredName"
>;

/** Call in the same transaction as every change to a searchable field. */
export async function syncRosterSearch(ctx: Pick<MutationCtx, "db">, user: SearchUser) {
  const words = new Set<string>();
  for (const field of [user.searchText, user.uniqueId, user.email ?? "", ...nameSearchValues(user)]) {
    const text = field.toLowerCase();
    for (const size of [3, 6]) {
      for (let start = 0; start + size <= text.length; start++) {
        words.add(token(text, start, size));
        // Never publish a partial index for a malformed oversized profile.
        // A missing link keeps roster queries on the complete scan path.
        if (words.size > 2048) {
          if (user.rosterSearchId) {
            await ctx.db.delete(user.rosterSearchId);
            await ctx.db.patch(user._id, { rosterSearchId: undefined });
          }
          return;
        }
      }
    }
  }
  const tokens = [...words].join(" ");
  if (user.rosterSearchId) {
    await ctx.db.patch(user.rosterSearchId, { tokens });
  } else {
    const rosterSearchId = await ctx.db.insert("rosterSearch", { userId: user._id, tokens });
    await ctx.db.patch(user._id, { rosterSearchId });
  }
}
