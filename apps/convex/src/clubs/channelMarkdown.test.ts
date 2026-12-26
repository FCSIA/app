import { describe, expect, test } from "vitest";
import {
  hasInlineMarkdownImage,
  markdownToPlainText,
  normalizePortableMessageBody,
  portableMentionTokens,
} from "./channelMarkdown";

describe("portable club message bodies", () => {
  test("derives readable plain text from supported Markdown", () => {
    expect(
      markdownToPlainText(
        "## Update\n\n- **Bring** your `laptop`\n- Read [the plan](https://example.com/plan)",
      ),
    ).toBe("Update\nBring your laptop\nRead the plan");
  });

  test("keeps the plain body for legacy messages", () => {
    expect(normalizePortableMessageBody("  Legacy @leaders message  ")).toEqual({
      body: "Legacy @leaders message",
      bodyMarkdown: undefined,
    });
  });

  test("treats Markdown as canonical when it is present", () => {
    expect(normalizePortableMessageBody("stale body", " **Current** update ")).toEqual({
      body: "Current update",
      bodyMarkdown: "**Current** update",
    });
  });

  test("resolves a named mention only through its stable link target", () => {
    const markdown =
      "Ask [@Alex Johnson](user://STU001) and [@Alex Johnson](user://STU002)";

    expect(markdownToPlainText(markdown)).toBe(
      "Ask @Alex Johnson and @Alex Johnson",
    );
    expect(portableMentionTokens("Ask @Alex Johnson", markdown)).toEqual([
      "STU001",
      "STU002",
    ]);
    expect(markdownToPlainText("Ask [@sreyas](user://sreyas) about it")).toBe(
      "Ask @sreyas about it",
    );
    expect(
      portableMentionTokens("Hello Sreyas", "Hello [Sreyas](user://sreyas) and @leaders"),
    ).toEqual(["sreyas", "leaders"]);
  });

  test("separates a linked mention from an immediately following word", () => {
    expect(markdownToPlainText("[@all](user://all)We meet")).toBe("@all We meet");
    expect(markdownToPlainText("[@all](user://all), meet")).toBe("@all, meet");
    expect(markdownToPlainText("[@all](user://all) meet")).toBe("@all meet");
  });

  test("keeps whiteboard links usable in plain text", () => {
    const url = "https://app.example/clubs/c/channels/ch?view=whiteboard&board=b";
    expect(markdownToPlainText(`[Sketch](${url})`)).toBe(`Sketch (${url})`);
    expect(markdownToPlainText(`[Sketch \\[A\\]](${url})`)).toBe(`Sketch [A] (${url})`);
    expect(markdownToPlainText("[Other](https://example.com/)")).toBe("Other");
  });

  test("detects inline images so uploads stay inside the attachment boundary", () => {
    expect(hasInlineMarkdownImage("![tracking pixel](https://example.com/pixel.png)")).toBe(true);
    expect(hasInlineMarkdownImage("![reference][avatar]")).toBe(true);
    expect(hasInlineMarkdownImage('<img src="https://example.com/pixel.png">')).toBe(true);
    expect(hasInlineMarkdownImage("[Open image](https://example.com/image.png)")).toBe(false);
  });
});
