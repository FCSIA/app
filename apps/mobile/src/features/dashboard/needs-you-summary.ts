import { timeAgo } from "@/lib/format";
import { DAY_MS } from "@/lib/time-window";
import { REPORTED_CONTENT_LABELS } from "~/apps/shared/labels";

export function reviewAge(createdAt: number, now: number) {
  const days = Math.floor((now - createdAt) / DAY_MS);
  return days >= 7
    ? { label: `Waiting ${days} days`, longWait: true }
    : { label: timeAgo(createdAt, now), longWait: false };
}

export function reportedItemTitle(type: string | undefined, content: {
  text: string;
  place: string | null;
  attachmentNames: string[];
  isDeleted: boolean;
} | null | undefined) {
  const kind = REPORTED_CONTENT_LABELS[type ?? ""] ?? "Reported item";
  if (!content) return kind;
  if (content.isDeleted) return `Deleted ${kind.toLowerCase()}`;

  const text = type === "CLUB_CHANNEL_MESSAGE" ? content.text : content.text.split("\n")[0];
  const preview = text?.replace(/\s+/g, " ").trim() || content.attachmentNames[0];
  if (preview) return preview.length > 140 ? `${preview.slice(0, 139).trimEnd()}…` : preview;
  return content.place ? `${kind} in ${content.place}` : kind;
}
