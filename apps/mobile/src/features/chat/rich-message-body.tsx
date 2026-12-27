import { useMemo } from "react";
import { Linking } from "react-native";
import {
  EnrichedMarkdownText,
  type MarkdownStyle,
} from "react-native-enriched-markdown";
import { Txt, useToast } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { proseFonts } from "@/lib/tokens";
import { classifyChatLink, sanitizeChatMarkdown } from "./chat-markdown";
import { hideChatGifLinks } from "~/apps/shared/chat/gifs";

type RichMessageBodyProps = {
  body: string;
  bodyMarkdown?: string;
};

export function RichMessageBody({ body, bodyMarkdown }: RichMessageBodyProps) {
  const source = bodyMarkdown || body;
  body = hideChatGifLinks(body, source);
  bodyMarkdown = bodyMarkdown ? hideChatGifLinks(bodyMarkdown, source) : undefined;
  const { color } = useTheme();
  const { showToast } = useToast();
  const markdown = useMemo(
    () => sanitizeChatMarkdown(bodyMarkdown?.trim() || ""),
    [bodyMarkdown],
  );
  const markdownStyle = useMemo<MarkdownStyle>(
    () => ({
      paragraph: {
        color: color("foreground"),
        fontFamily: proseFonts.regular,
        fontSize: 15,
        lineHeight: 22,
        marginTop: 0,
        marginBottom: 0,
      },
      strong: { color: color("foreground"), fontFamily: proseFonts.semibold, fontWeight: "normal" },
      em: { color: color("foreground") },
      underline: { color: color("foreground") },
      link: { color: color("primary"), underline: true },
      linkVariants: {
        "^user:": {
          color: color("primary"),
          backgroundColor: color("secondary"),
          underline: false,
        },
      },
      blockquote: {
        color: color("mutedForeground"),
        borderColor: color("border"),
        borderWidth: 2,
        gapWidth: 10,
        marginTop: 4,
        marginBottom: 4,
      },
      code: {
        color: color("foreground"),
        backgroundColor: color("muted"),
        borderColor: color("border"),
        fontSize: 14,
      },
      codeBlock: {
        color: color("foreground"),
        backgroundColor: color("muted"),
        borderColor: color("border"),
        borderRadius: 10,
        borderWidth: 1,
        padding: 10,
        marginTop: 4,
        marginBottom: 4,
      },
      list: {
        fontFamily: proseFonts.regular,
        color: color("foreground"),
        fontSize: 15,
        lineHeight: 21,
        markerColor: color("mutedForeground"),
        bulletColor: color("mutedForeground"),
        marginTop: 2,
        marginBottom: 2,
      },
    }),
    [color],
  );
  const canRenderAsPlainText = !markdown || markdown === body.trim();

  if (canRenderAsPlainText) {
    return body ? (
      <Txt prose style={{ fontSize: 15, lineHeight: 21 }}>
        {body}
      </Txt>
    ) : null;
  }

  return (
    <EnrichedMarkdownText
      markdown={markdown}
      flavor="github"
      // Holding a message opens its menu, which has Copy; selecting would open the phone's own on top.
      selectable={false}
      allowFontScaling
      maxFontSizeMultiplier={1.6}
      enableLinkPreview={false}
      containerStyle={{ width: "100%", alignSelf: "stretch" }}
      md4cFlags={{
        underline: true,
        superscript: false,
        subscript: false,
        highlight: false,
        latexMath: false,
      }}
      markdownStyle={markdownStyle}
      selectionColor={color("secondary")}
      onLinkPress={({ url }) => {
        const link = classifyChatLink(url);
        if (!link || link.kind === "mention") return;
        Linking.openURL(link.url).catch(() => {
          showToast({ title: "Link couldn’t be opened", tone: "warning" });
        });
      }}
    />
  );
}
