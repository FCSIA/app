import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Button, Card, TextField, Txt, useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

/** Approve and decline for a sponsor who was asked about this club event. */
export function EventReview({ eventId }: { eventId: Id<"events"> }) {
  const waiting = useQuery(api.events.approvals.listPendingForSponsor, {});
  const approve = useMutation(api.events.approvals.approveEvent);
  const reject = useMutation(api.events.approvals.rejectEvent);
  const { showToast } = useToast();
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState<"approve" | "reject" | null>(null);

  if (!waiting?.some((event) => event._id === eventId)) {
    return <Txt>Waiting for a sponsor to approve this event.</Txt>;
  }

  async function decide(decision: "approve" | "reject") {
    setSaving(decision);
    try {
      if (decision === "approve") await approve({ eventId });
      else await reject({ eventId, note: note.trim() || undefined });
      showToast({ title: decision === "approve" ? "Event approved" : "Event declined", tone: "success" });
      // A declined event is no longer this sponsor's to see.
      if (router.canGoBack()) router.back();
      else router.replace("/dashboard");
    } catch (error) {
      showToast({ title: decision === "approve" ? "Event not approved" : "Event not declined", body: errorMessage(error), tone: "warning" });
    } finally {
      setSaving(null);
    }
  }

  return (
    <Card style={{ gap: spacing.sm }}>
      <Txt variant="section">Waiting for your approval</Txt>
      {declining ? (
        <TextField accessibilityLabel="Reason" placeholder="What should change? (optional)" value={note} onChangeText={setNote} multiline style={{ minHeight: 72 }} />
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button
          title={declining ? "Decline" : "Approve"}
          size="sm"
          style={{ flex: 1 }}
          loading={saving !== null}
          onPress={() => void decide(declining ? "reject" : "approve")}
        />
        <Button
          title={declining ? "Back" : "Decline"}
          size="sm"
          variant={declining ? "ghost" : "tertiary"}
          style={{ flex: 1 }}
          disabled={saving !== null}
          onPress={() => setDeclining((current) => !current)}
        />
      </View>
    </Card>
  );
}
