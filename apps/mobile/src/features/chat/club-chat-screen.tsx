import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Linking,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { openPage } from "@/lib/open-page";
import { useMutation, usePaginatedQuery, useQuery } from "@/lib/convex-react";
import { MessageCircle, MoreHorizontal, PencilRuler, Search } from "lucide-react-native";
import {
  KeyboardGestureArea,
  KeyboardStickyView,
} from "react-native-keyboard-controller";
import { useSharedValue, withTiming } from "react-native-reanimated";
import { AppDetailHeader } from "@/components/screen";
import { Empty, IconButton, useToast } from "@/components/ui";
import { whiteboardsHref } from "@/features/whiteboard/board-actions";
import { errorMessage } from "@/lib/errors";
import { useCurrentUser, useLiveCurrentUser } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { AttachmentViewer } from "./attachment-viewer";
import { safeRemoteAttachmentUrl } from "./chat-attachments";
import { chatSafeAreaOffset } from "./chat-keyboard-layout";
import { ChannelDetailsSheet } from "./channel-details-sheet";
import { ChannelSwitcherSheet } from "./channel-switcher-sheet";
import { ChatComposer } from "./composer";
import { MessageActionsSheet } from "./message-actions-sheet";
import {
  createClientMessageIdentity,
  optimisticallyInsertPostedMessage,
  optimisticallyToggleMessageReaction,
  optimisticallyDeleteMessage,
  optimisticallyPinMessage,
  optimisticallyVoteInPoll,
} from "~/apps/shared/chat/optimistic-message";
import { textAfterSent } from "./text-after-sent";
import { ChatTimeline } from "./timeline";
import { isPdfAttachment } from "~/apps/shared/chat/attachments";
import {
  MAX_CHANNEL_POLL_OPTIONS,
  normalizeChatReaction,
  type ChannelVisibility,
} from "~/apps/shared/chat/protocol";
import { chatAuthorName, type ChatAttachment, type ChatMessage, type QuickReaction } from "./types";
import { pendingKey } from "./pending-actions";
import { MembersOnly } from "@/features/clubs/members-only";
import { TypingPresence } from "./typing-presence";
import { useBlockedPeople } from "./use-blocked-people";
import { useChatComposer } from "./use-chat-composer";
import { useChatDraft } from "./use-chat-draft";
import { useManagedChatAttachments } from "./use-managed-chat-attachments";
import { chatMessageLengthError } from "./chat-markdown";
import type { ChatMentionSuggestion } from "./mention-format";
import { buildChatMentionSuggestions } from "./mention-suggestions";
import { latestVisibleChatActivity } from "~/apps/shared/chat/activity";
import { channelVisibilityIcon } from "@/features/clubs/channel-visibility";
import { dismissPresentedChannelNotificationsThrough } from "@/lib/push";

type ClubChatScreenProps = {
  clubId: string;
  channelId: string;
  threadRootId?: string;
};

const MESSAGE_PAGE_SIZE = 30;
const CHAT_INPUT_NATIVE_ID = "club-chat-composer";

export function ClubChatScreen({
  clubId,
  channelId,
  threadRootId,
}: ClubChatScreenProps) {
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const user = useCurrentUser();
  const liveUser = useLiveCurrentUser();
  const {
    results,
    status: paginationStatus,
    loadMore,
  } = usePaginatedQuery(
    api.clubs.channels.getMessagePage,
    threadRootId
      ? "skip"
      : {
          clubId: clubId as Id<"clubs">,
          channelId: channelId as Id<"clubChannels">,
        },
    { initialNumItems: MESSAGE_PAGE_SIZE },
  );
  const thread = useQuery(
    api.clubs.channels.getThread,
    threadRootId
      ? {
          clubId: clubId as Id<"clubs">,
          channelId: channelId as Id<"clubChannels">,
          messageId: threadRootId as Id<"clubChannelMessages">,
        }
      : "skip",
  );
  const channelContext = useQuery(
    api.clubs.channels.getConversationContext,
    {
      clubId: clubId as Id<"clubs">,
      channelId: channelId as Id<"clubChannels">,
    },
  );
  const [mentionContextRequested, setMentionContextRequested] = useState(false);
  const mentionContext = useQuery(
    api.clubs.channels.getMentionContext,
    mentionContextRequested
      ? {
          clubId: clubId as Id<"clubs">,
          channelId: channelId as Id<"clubChannels">,
        }
      : "skip",
  );
  const { isHidden, confirmBlock } = useBlockedPeople();
  const messages = useMemo(
    () =>
      paginationStatus === "LoadingFirstPage"
        ? undefined
        : results.filter((message) => !isHidden(message)).reverse(),
    [isHidden, paginationStatus, results],
  );
  const latestVisibleActivity = useMemo(
    () => latestVisibleChatActivity(messages),
    [messages],
  );
  const postMessageMutation = useMutation(api.clubs.channels.postMessage);
  const postMessage = useMemo(
    () =>
      postMessageMutation.withOptimisticUpdate((localStore, args) => {
        if (!liveUser) return;
        optimisticallyInsertPostedMessage(localStore, args, {
          clubId: clubId as Id<"clubs">,
          author: liveUser,
        });
      }),
    [clubId, liveUser, postMessageMutation],
  );
  const updateMessage = useMutation(api.clubs.channels.updateMessage);
  const deleteMessageMutation = useMutation(api.clubs.channels.deleteMessage);
  const setPinnedMutation = useMutation(api.clubs.channels.setPinned);
  const toggleReactionMutation = useMutation(api.clubs.channels.toggleReaction);
  const votePollMutation = useMutation(api.clubs.channels.votePoll);
  const messageLocation = useMemo(
    () => ({
      clubId: clubId as Id<"clubs">,
      channelId: channelId as Id<"clubChannels">,
      threadId: threadRootId as Id<"clubChannelMessages"> | undefined,
    }),
    [channelId, clubId, threadRootId],
  );
  const toggleReaction = useMemo(
    () =>
      toggleReactionMutation.withOptimisticUpdate((localStore, args) => {
        if (!liveUser) return;
        optimisticallyToggleMessageReaction(localStore, args, {
          ...messageLocation,
          currentUserId: liveUser._id,
        });
      }),
    [liveUser, messageLocation, toggleReactionMutation],
  );
  const votePoll = useMemo(
    () =>
      votePollMutation.withOptimisticUpdate((localStore, args) =>
        optimisticallyVoteInPoll(localStore, args, messageLocation),
      ),
    [messageLocation, votePollMutation],
  );
  const deleteMessage = useMemo(
    () =>
      deleteMessageMutation.withOptimisticUpdate((localStore, { messageId }) =>
        optimisticallyDeleteMessage(localStore, messageId, messageLocation),
      ),
    [deleteMessageMutation, messageLocation],
  );
  const setPinned = useMemo(
    () =>
      setPinnedMutation.withOptimisticUpdate((localStore, args) =>
        optimisticallyPinMessage(localStore, args, messageLocation),
      ),
    [messageLocation, setPinnedMutation],
  );
  const reportMessage = useMutation(
    api.moderation.reports.submitClubChannelMessage,
  );
  const markChannelRead = useMutation(api.clubs.channels.markRead);
  const composer = useChatComposer();
  const attachments = useManagedChatAttachments();
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  const [viewedAttachment, setViewedAttachment] =
    useState<ChatAttachment | null>(null);
  const [pendingActions, setPendingActions] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [composerBaseHeight, setComposerBaseHeight] = useState(0);
  const composerBaseHeightRef = useRef(0);
  const extraContentPadding = useSharedValue(0);
  const pendingKeysRef = useRef(new Set<string>());
  const channel = channelContext?.channel;
  const canPost =
    channelContext === undefined ? undefined : !!channel?.viewerCanPost;
  const canCreatePoll = !!channelContext?.canCreatePolls;
  const canPinMessages = !!channelContext?.canPinMessages;
  const canModerateMessages = !!channelContext?.canModerateMessages;

  useEffect(() => {
    setMentionContextRequested(false);
  }, [channelId, clubId]);
  const lastMarkedActivityRef = useRef(0);
  const lastReadAttemptAtRef = useRef(0);
  const [isRouteFocused, setIsRouteFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setIsRouteFocused(true);
      return () => setIsRouteFocused(false);
    }, []),
  );

  useEffect(() => {
    lastMarkedActivityRef.current = 0;
    lastReadAttemptAtRef.current = 0;
  }, [channelId]);

  useEffect(() => {
    if (threadRootId || !isRouteFocused || !latestVisibleActivity) return;

    const markVisibleActivityRead = () => {
      if (AppState.currentState !== "active") return;
      if (latestVisibleActivity.occurredAt <= lastMarkedActivityRef.current) return;

      const previousActivity = lastMarkedActivityRef.current;
      lastMarkedActivityRef.current = latestVisibleActivity.occurredAt;
      lastReadAttemptAtRef.current = Date.now();
      void markChannelRead({
        channelId: channelId as Id<"clubChannels">,
        throughMessageId: latestVisibleActivity.messageId as Id<"clubChannelMessages">,
      })
        .then(() =>
          dismissPresentedChannelNotificationsThrough({
            channelId,
            throughCreatedAt: latestVisibleActivity.occurredAt,
          }),
        )
        .catch(() => {
          if (lastMarkedActivityRef.current === latestVisibleActivity.occurredAt) {
            lastMarkedActivityRef.current = previousActivity;
          }
        });
    };
    const delay = Math.max(
      0,
      3_000 - (Date.now() - lastReadAttemptAtRef.current),
    );
    const timeout = setTimeout(markVisibleActivityRead, delay);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") markVisibleActivityRead();
    });
    return () => {
      clearTimeout(timeout);
      subscription.remove();
    };
  }, [channelId, isRouteFocused, latestVisibleActivity, markChannelRead, threadRootId]);
  const threadRoot = threadRootId
    ? thread === undefined
      ? undefined
      : (thread?.root ?? null)
    : undefined;
  const timelineMessages = threadRootId
    ? thread === undefined
      ? undefined
      : (thread?.replies ?? []).filter((message) => !isHidden(message))
    : messages;
  const liveActionMessage = useMemo(() => {
    if (!actionMessage) return null;
    if (threadRoot?._id === actionMessage._id) return threadRoot;
    return (
      timelineMessages?.find((message) => message._id === actionMessage._id) ??
      actionMessage
    );
  }, [actionMessage, threadRoot, timelineMessages]);
  const threadIsMissing = !!threadRootId && thread !== undefined && !thread;
  const canLoadOlder = !threadRootId && paginationStatus === "CanLoadMore";
  const isLoadingOlder = !threadRootId && paginationStatus === "LoadingMore";
  const composerPending = pendingActions.has(pendingKey.composer);
  // The composer is a normal-flow sibling, so its height already reduces the
  // timeline viewport. Only the safe-area correction belongs in the dynamic
  // KeyboardChatScrollView/KeyboardStickyView translation offset.
  const keyboardSafeAreaOffset = chatSafeAreaOffset(insets.bottom, spacing.sm);
  const draftEnabled =
    composer.mode.kind === "message" || composer.mode.kind === "reply";
  const draftThreadId =
    threadRootId ??
    (composer.mode.kind === "reply" ? composer.mode.target._id : null);
  const draftIdentity = useMemo(
    () =>
      liveUser?._id
        ? {
            userId: liveUser._id,
            clubId,
            channelId,
            threadId: draftThreadId,
          }
        : null,
    [channelId, clubId, draftThreadId, liveUser?._id],
  );
  const { clear: clearDraft, flush: flushDraft } = useChatDraft({
    identity: draftIdentity,
    enabled: draftEnabled,
    getRevision: composer.getDraftRevision,
    plainText: composer.draft,
    markdown: composer.markdownDraft,
    onRestore: composer.restoreDraft,
  });
  const mentionSuggestions = useMemo<ChatMentionSuggestion[]>(
    () => buildChatMentionSuggestions(mentionContext),
    [mentionContext],
  );

  const handleComposerLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const height = event.nativeEvent.layout.height;
      const previousBaseHeight = composerBaseHeightRef.current;
      const baseHeight =
        previousBaseHeight === 0
          ? height
          : Math.min(previousBaseHeight, height);

      if (baseHeight !== previousBaseHeight) {
        composerBaseHeightRef.current = baseHeight;
        setComposerBaseHeight(baseHeight);
      }
      extraContentPadding.value = withTiming(Math.max(0, height - baseHeight), {
        duration: 180,
      });
    },
    [extraContentPadding],
  );

  const loadOlderMessages = useCallback(() => {
    if (paginationStatus === "CanLoadMore") loadMore(MESSAGE_PAGE_SIZE);
  }, [loadMore, paginationStatus]);

  const runPending = useCallback(
    async (
      key: string,
      operation: () => Promise<unknown>,
      errorTitle: string,
    ) => {
      if (pendingKeysRef.current.has(key)) return false;
      pendingKeysRef.current.add(key);
      setPendingActions(new Set(pendingKeysRef.current));
      try {
        await operation();
        return true;
      } catch (error) {
        showToast({
          title: errorTitle,
          body: errorMessage(error),
          tone: "warning",
        });
        return false;
      } finally {
        pendingKeysRef.current.delete(key);
        setPendingActions(new Set(pendingKeysRef.current));
      }
    },
    [showToast],
  );

  const latestComposerRef = useRef(composer);
  latestComposerRef.current = composer;

  const submitComposer = useCallback(async () => {
    if (pendingKeysRef.current.has(pendingKey.composer)) return;
    const mode = composer.mode;
    const draft = composer.draft.trim();

    if (mode.kind === "edit") {
      if (!draft) return;
      const lengthError = chatMessageLengthError(draft, composer.markdownDraft);
      if (lengthError) {
        showToast({ title: lengthError, tone: "warning" });
        return;
      }
      const completed = await runPending(
        pendingKey.composer,
        () =>
          updateMessage({
            messageId: mode.target._id,
            body: draft,
            bodyMarkdown: composer.markdownDraft.trim() || undefined,
          }),
        "Message wasn’t updated",
      );
      if (completed) {
        composer.reset();
        showToast({ title: "Message updated", tone: "success" });
      }
      return;
    }

    if (mode.kind === "report") {
      if (!draft) return;
      const completed = await runPending(
        pendingKey.composer,
        () =>
          reportMessage({
            messageId: mode.target._id,
            reason: draft,
          }),
        "Report wasn’t sent",
      );
      if (completed) {
        composer.reset();
        showToast({
          title: "Report sent",
          body: "School staff will look at it.",
          tone: "success",
        });
      }
      return;
    }

    if (canPost !== true) return;
    const pollOptions = composer.pollOptions
      .split(",")
      .map((option) => option.trim())
      .filter(Boolean)
      .slice(0, MAX_CHANNEL_POLL_OPTIONS);
    if (mode.kind === "poll" && pollOptions.length < 2) {
      showToast({ title: "Add at least two poll choices", tone: "warning" });
      return;
    }
    if (mode.kind !== "poll" && !draft && !attachments.hasReadyAttachments)
      return;
    if (mode.kind !== "poll") {
      const lengthError = chatMessageLengthError(draft, composer.markdownDraft);
      if (lengthError) {
        showToast({ title: lengthError, tone: "warning" });
        return;
      }
    }
    const parentMessageId = threadRootId
      ? (threadRootId as Id<"clubChannelMessages">)
      : mode.kind === "reply"
        ? (mode.target._id)
        : undefined;
    const clientIdentity = createClientMessageIdentity();
    const completed = await runPending(
      pendingKey.composer,
      () =>
        postMessage({
          channelId: channelId as Id<"clubChannels">,
          body: draft,
          bodyMarkdown:
            mode.kind === "poll"
              ? undefined
              : composer.markdownDraft.trim() || undefined,
          parentMessageId,
          attachments:
            mode.kind === "poll" ? [] : attachments.readyAttachmentUploadIds,
          ...clientIdentity,
          pollQuestion:
            mode.kind === "poll" ? composer.pollQuestion.trim() : undefined,
          pollOptions:
            mode.kind === "poll"
              ? pollOptions.map((label, index) => ({
                  id: `option-${index + 1}`,
                  label,
                }))
              : undefined,
        }),
      mode.kind === "reply" || threadRootId
        ? "Reply wasn’t sent"
        : "Message wasn’t sent",
    );
    if (completed) {
      attachments.markAttachmentsConsumed();
      if (draftEnabled) await clearDraft();
      const typed = latestComposerRef.current;
      composer.reset(
        textAfterSent(typed.draft, composer.draft),
        textAfterSent(typed.markdownDraft, composer.markdownDraft),
      );
    } else {
      await attachments.abandonAttachments();
    }
  }, [
    attachments.abandonAttachments,
    attachments.hasReadyAttachments,
    attachments.markAttachmentsConsumed,
    attachments.readyAttachmentUploadIds,
    canPost,
    channelId,
    clubId,
    composer,
    draftEnabled,
    clearDraft,
    postMessage,
    reportMessage,
    runPending,
    showToast,
    threadRootId,
    updateMessage,
  ]);

  const handleToggleReaction = useCallback(
    async (message: ChatMessage, emoji: QuickReaction) => {
      const reaction = normalizeChatReaction(emoji);
      if (!reaction) {
        showToast({
          title: "Reaction wasn’t updated",
          body: "That reaction is no longer supported.",
          tone: "warning",
        });
        return;
      }
      await runPending(
        pendingKey.reaction(message._id, reaction),
        () =>
          toggleReaction({
            messageId: message._id,
            emoji: reaction,
          }),
        "Reaction wasn’t updated",
      );
    },
    [runPending, toggleReaction],
  );

  const handleVotePoll = useCallback(
    async (message: ChatMessage, optionId: string) => {
      await runPending(
        pendingKey.poll(message._id),
        () =>
          votePoll({
            messageId: message._id,
            optionId,
          }),
        "Vote wasn’t updated",
      );
    },
    [runPending, votePoll],
  );

  const handleTogglePin = useCallback(
    async (message: ChatMessage) => {
      setActionMessage(null);
      const completed = await runPending(
        pendingKey.pin(message._id),
        () =>
          setPinned({
            messageId: message._id,
            pinned: !message.isPinned,
          }),
        message.isPinned ? "Message wasn’t unpinned" : "Message wasn’t pinned",
      );
      if (completed)
        showToast({
          title: message.isPinned ? "Message unpinned" : "Message pinned",
          tone: "success",
        });
    },
    [runPending, setPinned, showToast],
  );

  const deleteSelectedMessage = useCallback(
    async (message: ChatMessage) => {
      await runPending(
        pendingKey.delete(message._id),
        () =>
          deleteMessage({
            messageId: message._id,
          }),
        "Message wasn’t deleted",
      );
    },
    [deleteMessage, runPending],
  );

  const confirmDelete = useCallback(
    (message: ChatMessage) => {
      setActionMessage(null);
      Alert.alert("Delete this message?", "It’s removed for everyone in the channel. This can’t be undone.", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => void deleteSelectedMessage(message),
        },
      ]);
    },
    [deleteSelectedMessage],
  );

  const leaveComposerMode = useCallback(() => {
    void flushDraft().catch(() => {});
    void attachments.abandonAttachments();
  }, [attachments.abandonAttachments, flushDraft]);

  const startReply = useCallback(
    (message: ChatMessage) => {
      setActionMessage(null);
      leaveComposerMode();
      composer.startReply(message);
    },
    [composer.startReply, leaveComposerMode],
  );

  const startEdit = useCallback(
    (message: ChatMessage) => {
      setActionMessage(null);
      leaveComposerMode();
      composer.startEdit(message);
    },
    [composer.startEdit, leaveComposerMode],
  );

  const startReport = useCallback(
    (message: ChatMessage) => {
      setActionMessage(null);
      leaveComposerMode();
      composer.startReport(message);
    },
    [composer.startReport, leaveComposerMode],
  );

  const resetComposer = useCallback(() => {
    leaveComposerMode();
    composer.reset();
  }, [composer.reset, leaveComposerMode]);

  const startPoll = useCallback(() => {
    leaveComposerMode();
    composer.startPoll();
  }, [composer.startPoll, leaveComposerMode]);

  const openThread = useCallback(
    (message: ChatMessage) => {
      openPage(
        `/clubs/${clubId}/channels/${channelId}/threads/${message._id}`,
      );
    },
    [channelId, clubId],
  );

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [channelSwitcherOpen, setChannelSwitcherOpen] = useState(false);
  const switchChannel = useCallback(
    (nextChannelId: string) => {
      setChannelSwitcherOpen(false);
      leaveComposerMode();
      // Replace rather than push so back still returns to wherever the
      // channel was opened from instead of stepping through every channel.
      router.replace(`/clubs/${clubId}/channels/${nextChannelId}`);
    },
    [clubId, leaveComposerMode],
  );

  const openAttachment = useCallback(
    (attachment: ChatAttachment) => {
      if (!isPdfAttachment(attachment)) {
        setViewedAttachment(attachment);
        return;
      }

      const safeUrl = safeRemoteAttachmentUrl(attachment.fileUrl);
      if (!safeUrl) {
        setViewedAttachment(attachment);
        return;
      }

      void Linking.openURL(safeUrl).catch((error) => {
        setViewedAttachment(attachment);
        showToast({
          title: "PDF could not be opened",
          body: errorMessage(error),
          tone: "warning",
        });
      });
    },
    [showToast],
  );

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: color("background") }}
      edges={["top", "bottom", "left", "right"]}
    >
      <View style={{ flex: 1, backgroundColor: color("background") }}>
        <View
          style={{
            zIndex: 2,
            borderBottomWidth: 1,
            borderBottomColor: color("border"),
            backgroundColor: color("background"),
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 760,
              alignSelf: "center",
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.xs,
            }}
          >
            <AppDetailHeader
              title={threadRootId ? "Thread" : (channel?.name ?? "Channel")}
              subtitle={threadRootId ? channel?.name : channelContext?.clubName}
              onTitlePress={
                threadRootId || channelContext === null ? undefined : () => setChannelSwitcherOpen(true)
              }
              titleAccessibilityLabel={
                channel ? `${channel.name} channel, switch channel` : undefined
              }
              leading={
                <ChannelHeaderMark
                  thread={!!threadRootId}
                  visibility={channel?.visibility}
                />
              }
              action={
                threadRootId || channelContext === null ? undefined : (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing.xs,
                    }}
                  >
                    <IconButton
                      icon={Search}
                      label="Search channel"
                      size="xs"
                      variant="ghost"
                      onPress={() =>
                        openPage(
                          `/clubs/${clubId}/channels/${channelId}/search`,
                        )
                      }
                    />
                    {channelContext?.whiteboardsEnabled ? (
                      <IconButton
                        icon={PencilRuler}
                        label={channelContext.hasActiveWhiteboards ? "Whiteboards" : "Create whiteboard"}
                        size="xs"
                        variant="ghost"
                        onPress={() =>
                          openPage(whiteboardsHref(clubId, channelId))
                        }
                      />
                    ) : null}
                    <IconButton
                      icon={MoreHorizontal}
                      label="Channel details"
                      size="xs"
                      variant="ghost"
                      onPress={() => setDetailsOpen(true)}
                    />
                  </View>
                )
              }
            />
          </View>
        </View>

        <KeyboardGestureArea
          enableSwipeToDismiss
          interpolator="ios"
          offset={composerBaseHeight}
          style={{ flex: 1 }}
          textInputNativeID={CHAT_INPUT_NATIVE_ID}
        >
          {channelContext === null ? (
            <View style={{ flex: 1, justifyContent: "center" }}>
              <MembersOnly clubId={clubId} what="messages" />
            </View>
          ) : threadIsMissing ? (
            <View
              style={{
                flex: 1,
                paddingHorizontal: spacing.lg,
                justifyContent: "center",
              }}
            >
              <Empty
                icon={MessageCircle}
                title="This thread isn’t available"
                body="The original message may have been deleted."
              />
            </View>
          ) : (
            <ChatTimeline
              messages={timelineMessages}
              mediaActive={isRouteFocused && !viewedAttachment}
              threadRoot={threadRoot}
              threadHasMoreReplies={thread?.hasMoreReplies}
              canPost={canPost}
              canLoadOlder={canLoadOlder}
              isLoadingOlder={isLoadingOlder}
              keyboardOffset={keyboardSafeAreaOffset}
              extraContentPadding={extraContentPadding}
              pendingActions={pendingActions}
              onLoadOlder={loadOlderMessages}
              onLongPress={setActionMessage}
              onReply={startReply}
              onOpenThread={openThread}
              onToggleReaction={handleToggleReaction}
              onVotePoll={handleVotePoll}
              onOpenAttachment={openAttachment}
            />
          )}

          {!threadIsMissing && channelContext !== null ? (
            <KeyboardStickyView
              offset={{ closed: 0, opened: keyboardSafeAreaOffset }}
            >
              {isRouteFocused ? (
                <TypingPresence
                  clubId={clubId as Id<"clubs">}
                  channelId={channelId as Id<"clubChannels">}
                  revision={composer.draftRevision}
                  hasText={composer.draft.trim().length > 0}
                  canPost={!!canPost}
                />
              ) : null}
              <ChatComposer
                composer={composer}
                canPost={canPost}
                isPending={composerPending}
                channelName={channel?.name}
                threadMode={!!threadRootId}
                canCreatePoll={canCreatePoll}
                attachments={attachments.items}
                attachmentPickerBusy={attachments.pickerBusy}
                canPickAttachments={attachments.canPickAttachments}
                hasReadyAttachments={attachments.hasReadyAttachments}
                attachmentSubmissionBlocked={
                  attachments.attachmentSubmissionBlocked
                }
                suggestions={mentionSuggestions}
                onMentionIntent={() => setMentionContextRequested(true)}
                inputNativeID={CHAT_INPUT_NATIVE_ID}
                onLayout={handleComposerLayout}
                onReset={resetComposer}
                onPickAttachments={() => void attachments.pickAttachments()}
                onRemoveAttachment={(localId) =>
                  void attachments.removeAttachment(localId)
                }
                onStartPoll={startPoll}
                onSubmit={() => void submitComposer()}
              />
            </KeyboardStickyView>
          ) : null}
        </KeyboardGestureArea>
      </View>

      <MessageActionsSheet
        message={liveActionMessage}
        currentUserId={user?._id}
        canPost={canPost}
        canPinMessages={canPinMessages}
        canModerateMessages={canModerateMessages}
        pendingActions={pendingActions}
        onClose={() => setActionMessage(null)}
        onReply={startReply}
        onEdit={startEdit}
        onReport={startReport}
        onBlock={(message) => {
          setActionMessage(null);
          confirmBlock(message.authorId, chatAuthorName(message));
        }}
        onDelete={confirmDelete}
        onTogglePin={handleTogglePin}
        onToggleReaction={handleToggleReaction}
      />
      {threadRootId ? null : (
        <ChannelDetailsSheet
          open={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          clubId={clubId}
          channelId={channelId}
          channelName={channel?.name ?? "channel"}
        />
      )}
      {threadRootId ? null : (
        <ChannelSwitcherSheet
          open={channelSwitcherOpen}
          clubId={clubId}
          currentChannelId={channelId}
          onClose={() => setChannelSwitcherOpen(false)}
          onSelect={switchChannel}
        />
      )}
      <AttachmentViewer
        attachment={viewedAttachment}
        onClose={() => setViewedAttachment(null)}
      />
    </SafeAreaView>
  );
}

function ChannelHeaderMark({
  thread,
  visibility,
}: {
  thread: boolean;
  visibility?: ChannelVisibility;
}) {
  const { color } = useTheme();
  const Icon = thread ? MessageCircle : channelVisibilityIcon(visibility ?? "PUBLIC");
  return (
    <View
      style={{
        width: 24,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon size={18} color={color("mutedForeground")} strokeWidth={1.75} />
    </View>
  );
}
