import { describe, expect, test } from "vitest";
import {
  createClientMessageIdentity,
  createOptimisticMessageShape,
  votedPoll,
  type OptimisticMessageShapeAuthor,
  deletedMessage,
} from "./optimistic-message-shape";

const author = {
  _id: "user-1",
  uniqueId: "STU001",
  firstName: "Alex",
  lastName: "Johnson",
  email: "alex@example.edu",
  roles: ["STUDENT"],
  avatarUrl: undefined,
} satisfies OptimisticMessageShapeAuthor;

describe("mobile optimistic chat messages", () => {
  test("keeps the preferred author name while a message is sending", () => {
    const message = createOptimisticMessageShape(
      { channelId: "channel-1", body: "Hello", clientGeneratedId: "name-1", clientSentAt: 100 },
      { ...author, preferredName: "Lex" },
    );
    expect(message?.author).toMatchObject({ firstName: "Alex", lastName: "Johnson", preferredName: "Lex" });
  });

  test("creates a stable local row from client mutation metadata", () => {
    const message = createOptimisticMessageShape(
      {
        channelId: "channel-1",
        body: "  Ready for kickoff  ",
        bodyMarkdown: "**Ready** for kickoff",
        clientGeneratedId: "local-1",
        clientSentAt: 1_720_000_000_000,
      },
      author,
    );

    expect(message).toMatchObject({
      _id: "optimistic:local-1",
      authorId: "user-1",
      body: "Ready for kickoff",
      bodyMarkdown: "**Ready** for kickoff",
      createdAt: "2024-07-03T09:46:40.000Z",
      clientGeneratedId: "local-1",
      deliveryState: "sending",
    });
  });

  test("requires replay-stable identity metadata", () => {
    expect(
      createOptimisticMessageShape(
        {
          channelId: "channel-1",
          body: "Hello",
        },
        author,
      ),
    ).toBeNull();

    const first = createClientMessageIdentity(100);
    const second = createClientMessageIdentity(100);
    expect(first.clientSentAt).toBe(100);
    expect(second.clientSentAt).toBe(100);
    expect(first.clientGeneratedId).not.toBe(second.clientGeneratedId);
  });
});

describe("votedPoll", () => {
  const poll = {
    question: "Lunch?",
    options: [
      { id: "a", label: "Pizza", count: 2, votedByCurrentUser: false },
      { id: "b", label: "Tacos", count: 1, votedByCurrentUser: false },
    ],
    totalVotes: 3,
  };
  const counts = (value: typeof poll) => [...value.options.map((option) => option.count), value.totalVotes];

  test("adds, moves and takes back a vote", () => {
    const voted = votedPoll(poll, "a");
    expect(counts(voted)).toEqual([3, 1, 4]);
    const moved = votedPoll(voted, "b");
    expect(counts(moved)).toEqual([2, 2, 4]);
    expect(moved.options.map((option) => option.votedByCurrentUser)).toEqual([false, true]);
    expect(counts(votedPoll(moved, "b"))).toEqual([2, 1, 3]);
  });

  test("ignores a choice that no longer exists", () => {
    expect(votedPoll(poll, "gone")).toBe(poll);
  });
});

test("a deleted message keeps its place and author but none of its content", () => {
  const message = { _id: "m1", author: "Alex", body: "secret", isPinned: true, attachments: ["photo"], replyCount: 2 };
  expect(deletedMessage(message, 0)).toMatchObject({
    _id: "m1", author: "Alex", replyCount: 2,
    body: "", isPinned: false, attachments: [], reactions: [], poll: null,
    isDeleted: true, deletedAt: "1970-01-01T00:00:00.000Z",
  });
});
