import { optimisticMessageId } from "./protocol";

/** Framework-neutral shape used by both chat clients. */
export type OptimisticMessageShapeAuthor = {
  _id: string;
  uniqueId: string;
  firstName: string;
  lastName: string;
  preferredName?: string | null;
  email?: string | null;
  roles: readonly string[];
  avatarUrl?: string | null;
};

export type OptimisticMessageShapeInput = {
  channelId: string;
  body: string;
  bodyMarkdown?: string;
  bodyRich?: unknown;
  parentMessageId?: string;
  replyToMessageId?: string;
  pollQuestion?: string;
  pollOptions?: Array<{ id: string; label: string }>;
  clientGeneratedId?: string;
  clientSentAt?: number;
};

let clientMessageSequence = 0;

export function createClientMessageIdentity(now = Date.now()) {
  clientMessageSequence = (clientMessageSequence + 1) % 1_000_000;
  return {
    clientGeneratedId: `${now.toString(36)}-${clientMessageSequence.toString(36)}-${Math.random().toString(36).slice(2, 9)}`,
    clientSentAt: now,
  };
}

export function createOptimisticMessageShape(
  args: OptimisticMessageShapeInput,
  author: OptimisticMessageShapeAuthor,
) {
  if (!args.clientGeneratedId || !Number.isFinite(args.clientSentAt)) {
    return null;
  }
  const sentAt = args.clientSentAt as number;
  const createdAt = new Date(sentAt).toISOString();
  const optimisticId = optimisticMessageId(args.clientGeneratedId);
  const poll =
    args.pollQuestion && args.pollOptions?.length
      ? {
          question: args.pollQuestion,
          options: args.pollOptions.map((option) => ({
            ...option,
            count: 0,
            votedByCurrentUser: false,
          })),
          totalVotes: 0,
          votesTruncated: false,
        }
      : null;

  return {
    _id: optimisticId,
    _creationTime: sentAt,
    channelId: args.channelId,
    authorId: author._id,
    parentMessageId: args.parentMessageId,
    replyToMessageId: args.replyToMessageId,
    body: args.body.trim(),
    bodyMarkdown: args.bodyMarkdown?.trim() || undefined,
    bodyRich: args.bodyRich,
    isPinned: false,
    pinnedAt: null,
    pollQuestion: args.pollQuestion,
    pollOptions: args.pollOptions,
    deletedAt: null,
    createdAt,
    updatedAt: createdAt,
    threadRootId: args.parentMessageId ?? optimisticId,
    author: {
      _id: author._id,
      uniqueId: author.uniqueId,
      firstName: author.firstName,
      lastName: author.lastName,
      preferredName: author.preferredName,
      email: author.email ?? null,
      roles: [...author.roles],
      avatarUrl: author.avatarUrl ?? null,
    },
    mentions: [],
    attachments: [],
    attachmentsTruncated: false,
    reactions: [],
    reactionsTruncated: false,
    replies: [],
    replyCount: 0,
    replyCountIsExact: true,
    hasReplies: false,
    latestReplyPreview: null,
    poll,
    isDeleted: false,
    clientGeneratedId: args.clientGeneratedId,
    deliveryState: "sending" as const,
  };
}

type PollShape = {
  options: { id: string; count: number; votedByCurrentUser: boolean }[];
  totalVotes: number;
};

/** A poll after the viewer picks a choice; picking their own choice again removes the vote. */
export function votedPoll<Poll extends PollShape>(poll: Poll, optionId: string): Poll {
  if (!poll.options.some((option) => option.id === optionId)) return poll;
  const previous = poll.options.find((option) => option.votedByCurrentUser);
  const removing = previous?.id === optionId;
  return {
    ...poll,
    options: poll.options.map((option) => {
      const voted = option.id === optionId && !removing;
      const change = Number(voted) - Number(option.votedByCurrentUser);
      return change ? { ...option, count: Math.max(0, option.count + change), votedByCurrentUser: voted } : option;
    }),
    totalVotes: Math.max(0, poll.totalVotes + (removing ? -1 : previous ? 0 : 1)),
  };
}

/** What a message becomes when it is deleted: its place in the chat stays, everything in it goes. */
export function deletedMessage<Message extends object>(message: Message, now = Date.now()) {
  return {
    ...message,
    body: "",
    bodyMarkdown: undefined,
    bodyRich: undefined,
    isPinned: false,
    pinnedAt: null,
    pollQuestion: undefined,
    pollOptions: undefined,
    poll: null,
    attachments: [],
    reactions: [],
    isDeleted: true,
    deletedAt: new Date(now).toISOString(),
  };
}
