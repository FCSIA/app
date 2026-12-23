import { router } from "expo-router";
import { LockKeyhole } from "lucide-react-native";
import { Button, Empty } from "@/components/ui";

/** Shown to someone who opened a page of a club they aren’t in. */
export function MembersOnly({ clubId, what }: { clubId: string; what: string }) {
  return (
    <Empty
      icon={LockKeyhole}
      title="Members only"
      body={`Join the club to see its ${what}.`}
      action={<Button title="See the club" size="sm" onPress={() => router.replace(`/clubs/${clubId}`)} />}
    />
  );
}
