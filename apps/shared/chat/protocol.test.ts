import { describe, expect, test } from "vitest";
import {
  MENTION_MARKDOWN_LINK,
  isMentionHref,
  mentionHref,
  normalizeChatReaction,
} from "./protocol";

describe("chat reactions", () => {
  test("keeps canonical tokens and normalizes legacy glyphs", () => {
    expect(normalizeChatReaction("FIRE")).toBe("FIRE");
    expect(normalizeChatReaction("🔥")).toBe("FIRE");
    expect(normalizeChatReaction("❤️")).toBe("HEART");
    expect(normalizeChatReaction("💀")).toBe("SKULL");
    expect(normalizeChatReaction("😂")).toBeNull();
  });
});

describe("mention links", () => {
  test("round-trip through Markdown", () => {
    const markdown = `Hi [@Alex](${mentionHref("AB-12")}) and [@Sam](${mentionHref("CD_34")})`;
    expect(Array.from(markdown.matchAll(MENTION_MARKDOWN_LINK), (match) => match[1])).toEqual(["AB-12", "CD_34"]);
    expect(isMentionHref(mentionHref("AB-12"))).toBe(true);
    expect(isMentionHref("https://example.com")).toBe(false);
  });
});
