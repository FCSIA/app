'use client';
import { PenTool } from 'lucide-react';

import { Fragment, type ReactNode } from 'react';
import type { Value } from 'platejs';
import { MarkdownBody } from '@/components/ui/markdown-body';
import { cn } from '@/lib/utils';
import { useOrigin } from '@/hooks/use-origin';
import { extractChatGifLinks, hideChatGifLinks } from '~/apps/shared/chat/gifs';
import { isMentionHref } from '~/apps/shared/chat/protocol';
import {
  allowedMessageHref,
  isRichTextLeaf,
  isWhiteboardHref,
  normalizeClubChannelMessageBody,
  serializeClubChannelMessageMarkdown,
  serializeClubChannelMessagePlainText,
  type ClubChannelMessageRichBody,
  type RichTextLeaf,
  type RichTextNode,
} from '@/components/chat/mention-serialize';

type MentionBodyProps = {
  body: string;
  bodyMarkdown?: string | null;
  bodyRich?: ClubChannelMessageRichBody | null;
  className?: string;
};

/** A board linked from a message. It opens in the app, not in a new tab. */
function WhiteboardTag({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="relative z-10 inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 align-middle font-medium text-primary-ink no-underline outline-none hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring">
      <PenTool className="size-3.5 shrink-0" aria-hidden />
      {children}
    </a>
  );
}

function renderLeafContent(leaf: RichTextLeaf, keyBase: string) {
  return leaf.text.split(/(@[A-Za-z0-9_-]+)/g).map((part, index) => {
    if (!part) return null;

    const className = cn(
      leaf.bold && 'font-semibold',
      leaf.italic && 'italic',
      leaf.underline && 'underline decoration-[0.08em] underline-offset-[0.18em]',
      /^@[A-Za-z0-9_-]+$/.test(part) &&
        'rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary-ink',
    );

    if (!className) {
      return <Fragment key={`${keyBase}-${index}`}>{part}</Fragment>;
    }

    return (
      <span key={`${keyBase}-${index}`} className={className}>
        {part}
      </span>
    );
  });
}

function renderInlineNode(node: RichTextNode, keyBase: string, origin: string): ReactNode {
  if (isRichTextLeaf(node)) {
    return renderLeafContent(node, keyBase);
  }

  if (node.type === 'mention' && typeof node.value === 'string') {
    return (
      <span
        key={keyBase}
        className="rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary-ink"
      >
        @{node.value}
      </span>
    );
  }

  if (node.type === 'whiteboard_link' && typeof node.value === 'string' && typeof node.url === 'string') {
    if (isWhiteboardHref(node.url, origin)) return <WhiteboardTag key={keyBase} href={node.url}>{node.value}</WhiteboardTag>;
    const href = allowedMessageHref(node.url);
    return href ? <a key={keyBase} href={href} target="_blank" rel="noreferrer noopener">{node.value}</a> : node.value;
  }

  return (node.children ?? []).map((child, index) =>
    renderInlineNode(child, `${keyBase}-${index}`, origin),
  );
}

function renderBlockNode(node: RichTextNode, index: number, origin: string) {
  if (isRichTextLeaf(node)) {
    return (
      <p key={`leaf-${index}`} className="whitespace-pre-wrap">
        {renderLeafContent(node, `leaf-${index}`)}
      </p>
    );
  }

  const content = (node.children ?? []).map((child, childIndex) =>
    renderInlineNode(child, `node-${index}-${childIndex}`, origin),
  );
  const isEmpty = content.every((child) => child === null);

  if (node.type === 'blockquote') {
    return (
      <blockquote
        key={`blockquote-${index}`}
        className="border-l-2 border-primary/30 pl-4 text-muted-foreground"
      >
        {isEmpty ? <br /> : content}
      </blockquote>
    );
  }

  return (
    <p key={`paragraph-${index}`} className="whitespace-pre-wrap">
      {isEmpty ? <br /> : content}
    </p>
  );
}

function messageUrlTransform(url: string) {
  return allowedMessageHref(url.replace(/(?:\\|%5c)([_*~])/gi, '$1')) ?? '';
}

export function MentionBody({ body, bodyMarkdown, bodyRich, className }: MentionBodyProps) {
  const origin = useOrigin();
  const source = bodyMarkdown || body;
  if (extractChatGifLinks(source).length) {
    bodyMarkdown = hideChatGifLinks(bodyMarkdown || serializeClubChannelMessageMarkdown(
      normalizeClubChannelMessageBody(bodyRich, body) as Value,
    ), source);
    if (!bodyMarkdown.trim()) return null;
  }
  if (bodyMarkdown?.trim()) {
    return (
      <div
        className={cn(
          'typeset typeset-chat max-w-none',
          className,
        )}
      >
        <MarkdownBody
          urlTransform={messageUrlTransform}
          components={{
            img: () => null,
            a: ({ href, children }) => {
              const safeHref = allowedMessageHref(href);
              if (!safeHref || isMentionHref(safeHref)) {
                return (
                  <span className="rounded-md bg-primary/10 px-1.5 py-0.5 font-medium text-primary-ink">
                    {children}
                  </span>
                );
              }
              if (isWhiteboardHref(safeHref, origin)) return <WhiteboardTag href={safeHref}>{children}</WhiteboardTag>;
              return (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="relative z-10 -mx-0.5 rounded-sm px-0.5 py-1 touch-manipulation outline-none transition-colors hover:bg-primary/10 focus-visible:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                >
                  {children}
                </a>
              );
            },
            strong: ({ node, children }) => {
              const start = node?.position?.start.offset;
              const marker = start === undefined ? null : bodyMarkdown.slice(start, start + 2);
              return marker === '__' ? <u>{children}</u> : <strong>{children}</strong>;
            },
          }}
        >
          {bodyMarkdown}
        </MarkdownBody>
      </div>
    );
  }

  const value = normalizeClubChannelMessageBody(bodyRich, body) as RichTextNode[];
  const hasContent = serializeClubChannelMessagePlainText(value as Value).trim().length > 0;

  if (!hasContent) {
    return null;
  }

  return (
    <div className={cn('typeset typeset-chat text-foreground', className)}>
      {value.map((node, index) => renderBlockNode(node, index, origin))}
    </div>
  );
}
