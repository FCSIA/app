import { useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import {
  BarChart3,
  ImagePlay,
  MessageCircle,
  Paperclip,
  Pencil,
  Send,
  ShieldAlert,
  X,
} from "lucide-react-native";
import Animated, {
  FadeInDown,
  FadeOutDown,
  useReducedMotion,
} from "react-native-reanimated";
import { Button, IconButton, TextField, Txt } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import { AttachmentComposer } from "./attachment-composer";
import { chatMessageLengthError } from "./chat-markdown";
import type { ChatMentionSuggestion } from "./mention-format";
import { ComposerToolButton, RichChatInput } from "./rich-chat-input";
import type { ChatComposerController } from "./use-chat-composer";
import type { ManagedChatAttachment } from "./use-managed-chat-attachments";
import { chatAuthorName } from "./types";
import { SchoolGifPicker } from "./school-gif-picker";
import { MAX_CHANNEL_MESSAGE_MARKDOWN_CHARACTERS } from "~/apps/shared/chat/protocol";
import { extractChatGifLinks } from "~/apps/shared/chat/gifs";

type ChatComposerProps = {
  composer: ChatComposerController;
  canPost?: boolean;
  isPending: boolean;
  channelName?: string;
  threadMode?: boolean;
  canCreatePoll?: boolean;
  attachments: ManagedChatAttachment[];
  attachmentPickerBusy: boolean;
  canPickAttachments: boolean;
  hasReadyAttachments: boolean;
  attachmentSubmissionBlocked: boolean;
  suggestions: ChatMentionSuggestion[];
  onMentionIntent: () => void;
  inputNativeID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
  onReset: () => void;
  onPickAttachments: () => void;
  onRemoveAttachment: (localId: string) => void;
  onStartPoll: () => void;
  onSubmit: () => void;
};

export function ChatComposer({
  composer,
  canPost,
  isPending,
  channelName,
  threadMode = false,
  canCreatePoll = false,
  attachments,
  attachmentPickerBusy,
  canPickAttachments,
  hasReadyAttachments,
  attachmentSubmissionBlocked,
  suggestions,
  onMentionIntent,
  inputNativeID,
  onLayout,
  onReset,
  onPickAttachments,
  onRemoveAttachment,
  onStartPoll,
  onSubmit,
}: ChatComposerProps) {
  const { color } = useTheme();
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const requiresPostingPermission =
    composer.mode.kind === "message" ||
    composer.mode.kind === "reply" ||
    composer.mode.kind === "poll";
  const unavailable = requiresPostingPermission && canPost !== true;
  const lengthError = chatMessageLengthError(
    composer.draft,
    composer.markdownDraft,
  );

  return (
    <View
      onLayout={onLayout}
      style={{
        width: "100%",
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: color("border"),
        backgroundColor: color("background"),
      }}
    >
      <View
        style={{
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          paddingBottom: spacing.sm,
          gap: spacing.xs,
        }}
      >
        {unavailable ? (
          <View style={{ minHeight: 44, justifyContent: "center" }}>
            <Txt variant="label" tone="muted">
              {canPost === undefined
                ? "Loading channel…"
                : "This channel is read-only."}
            </Txt>
          </View>
        ) : composer.mode.kind === "edit" ? (
          <>
            <ComposerModeHeader
              icon={Pencil}
              label="Edit message"
              onClose={onReset}
            />
            <RichChatInput
              accessibilityLabel="Edit message"
              placeholder="Message"
              plainText={composer.draft}
              markdown={composer.markdownDraft}
              onChange={composer.setRichDraft}
              editable={!isPending}
              nativeID={inputNativeID}
              focusOn={composer.mode.target._id}
              suggestions={suggestions}
              onMentionIntent={onMentionIntent}
            />
            <ComposerLengthStatus
              error={lengthError}
              markdownLength={composer.markdownDraft.length}
            />
            <Button
              title="Save changes"
              size="sm"
              loading={isPending}
              disabled={!composer.draft.trim() || !!lengthError}
              onPress={onSubmit}
            />
          </>
        ) : composer.mode.kind === "report" ? (
          <>
            <ComposerModeHeader
              icon={ShieldAlert}
              label={`Report ${chatAuthorName(composer.mode.target)}’s message`}
              detail={composer.mode.target.body}
              onClose={onReset}
            />
            <Txt variant="caption" tone="muted">
              School staff will read this. {chatAuthorName(composer.mode.target)} won’t.
            </Txt>
            <PlainChatInput
              accessibilityLabel="Reason for report"
              placeholder="What happened?"
              value={composer.draft}
              onChangeText={composer.setDraft}
              editable={!isPending}
              nativeID={inputNativeID}
            />
            <Button
              title="Send report"
              size="sm"
              loading={isPending}
              disabled={!composer.draft.trim()}
              onPress={onSubmit}
            />
          </>
        ) : composer.mode.kind === "poll" ? (
          <>
            <ComposerModeHeader
              icon={BarChart3}
              label="Create a poll"
              onClose={onReset}
            />
            <TextField
              accessibilityLabel="Poll question"
              placeholder="Question"
              value={composer.pollQuestion}
              onChangeText={composer.setPollQuestion}
              editable={!isPending}
              returnKeyType="next"
            />
            <TextField
              accessibilityLabel="Poll choices"
              placeholder="Choices separated by commas"
              value={composer.pollOptions}
              onChangeText={composer.setPollOptions}
              editable={!isPending}
            />
            <PlainChatInput
              accessibilityLabel="Optional poll message"
              placeholder="Add a note (optional)"
              value={composer.draft}
              onChangeText={composer.setDraft}
              editable={!isPending}
              nativeID={inputNativeID}
            />
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.sm,
              }}
            >
              <Txt variant="caption" tone="muted" style={{ flex: 1 }}>
                Add 2–6 choices.
              </Txt>
              <Button
                title="Post poll"
                size="sm"
                icon={Send}
                loading={isPending}
                disabled={
                  !composer.pollQuestion.trim() || !composer.pollOptions.trim()
                }
                onPress={onSubmit}
              />
            </View>
          </>
        ) : (
          <>
            {composer.mode.kind === "reply" ? (
              <ComposerModeHeader
                icon={MessageCircle}
                label={`Replying to ${chatAuthorName(composer.mode.target)}`}
                detail={composer.mode.target.body}
                onClose={onReset}
              />
            ) : null}
            <AttachmentComposer
              items={attachments}
              disabled={isPending}
              onRemove={onRemoveAttachment}
            />
            <RichChatInput
              accessibilityLabel={
                threadMode || composer.mode.kind === "reply"
                  ? "Reply"
                  : "Message channel"
              }
              placeholder={
                threadMode
                  ? "Reply in thread"
                  : composer.mode.kind === "reply"
                    ? "Write a reply"
                    : `Message #${channelName ?? "channel"}`
              }
              plainText={composer.draft}
              markdown={composer.markdownDraft}
              onChange={composer.setRichDraft}
              // Stays editable while sending: iOS closes the keyboard on a read-only input.
              editable
              nativeID={inputNativeID}
              focusOn={composer.mode.kind === "reply" ? composer.mode.target._id : undefined}
              suggestions={suggestions}
              onMentionIntent={onMentionIntent}
              toolbarActions={
                <>
                  <ComposerToolButton
                    icon={Paperclip}
                    label="Attach"
                    disabled={isPending || !canPickAttachments}
                    onPress={onPickAttachments}
                  />
                  <ComposerToolButton
                    icon={ImagePlay}
                    label="GIF"
                    disabled={
                      isPending ||
                      extractChatGifLinks(
                        composer.markdownDraft || composer.draft,
                      ).length >= 5
                    }
                    onPress={() => setGifPickerOpen(true)}
                  />
                  {canCreatePoll ? (
                    <ComposerToolButton
                      icon={BarChart3}
                      label="Poll"
                      disabled={isPending}
                      onPress={onStartPoll}
                    />
                  ) : null}
                </>
              }
              toolbarTrailing={
                <IconButton
                  icon={Send}
                  label={
                    threadMode || composer.mode.kind === "reply"
                      ? "Send reply"
                      : "Send message"
                  }
                  size="xs"
                  variant="primary"
                  disabled={
                    isPending ||
                    attachmentPickerBusy ||
                    attachmentSubmissionBlocked ||
                    (!composer.draft.trim() && !hasReadyAttachments) ||
                    !!lengthError
                  }
                  onPress={onSubmit}
                />
              }
            />
            <ComposerLengthStatus
              error={lengthError}
              markdownLength={composer.markdownDraft.length}
            />
          </>
        )}
      </View>
      {gifPickerOpen ? (
        <SchoolGifPicker
          open
          onClose={() => setGifPickerOpen(false)}
          onSelect={(gif) => {
            composer.setRichDraft(
              `${composer.draft.trimEnd()}${composer.draft.trim() ? "\n" : ""}${gif.url}`,
              `${composer.markdownDraft.trimEnd()}${composer.markdownDraft.trim() ? "\n" : ""}${gif.url}`,
            );
            setGifPickerOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

const MARKDOWN_LENGTH_WARNING_THRESHOLD = MAX_CHANNEL_MESSAGE_MARKDOWN_CHARACTERS - 2_000;

function ComposerLengthStatus({
  error,
  markdownLength,
}: {
  error: string | null;
  markdownLength: number;
}) {
  if (!error && markdownLength < MARKDOWN_LENGTH_WARNING_THRESHOLD) return null;
  return (
    <Txt variant="caption" tone={error ? "destructive" : "muted"}>
      {error ??
        `${markdownLength.toLocaleString()} / ${MAX_CHANNEL_MESSAGE_MARKDOWN_CHARACTERS.toLocaleString()} characters`}
    </Txt>
  );
}

function PlainChatInput({
  style,
  ...props
}: React.ComponentProps<typeof TextField>) {
  return <TextField multiline style={[{ maxHeight: 120 }, style]} {...props} />;
}

function ComposerModeHeader({
  icon: Icon,
  label,
  detail,
  onClose,
}: {
  icon: typeof Pencil;
  label: string;
  detail?: string;
  onClose: () => void;
}) {
  const { color } = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.duration(160)}
      exiting={reduceMotion ? undefined : FadeOutDown.duration(120)}
      style={{
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
      }}
    >
      <Icon size={17} color={color("primary")} strokeWidth={1.75} />
      <View style={{ minWidth: 0, flex: 1 }}>
        <Txt variant="label" numberOfLines={1} style={{ fontWeight: "600" }}>
          {label}
        </Txt>
        {detail ? (
          <Txt variant="caption" tone="muted" numberOfLines={1}>
            {detail}
          </Txt>
        ) : null}
      </View>
      <IconButton
        icon={X}
        label={`Close ${label.toLowerCase()}`}
        size="sm"
        variant="ghost"
        onPress={onClose}
      />
    </Animated.View>
  );
}
