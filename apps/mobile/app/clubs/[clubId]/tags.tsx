import { useLocalSearchParams } from "expo-router";
import { MentionGroupsScreen } from "@/features/clubs/mention-groups-screen";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

export default function ClubTagsRoute() {
  const { clubId } = useLocalSearchParams<{ clubId: string }>();
  return <MentionGroupsScreen clubId={clubId as Id<"clubs">} />;
}
