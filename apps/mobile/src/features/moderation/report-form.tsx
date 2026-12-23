import { useState } from "react";
import { Button, TextField, useToast } from "@/components/ui";
import { useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";

type ReportFormProps = {
  contentType: "ANNOUNCEMENT" | "EVENT";
  contentId: string;
  reportedUserId?: Id<"users">;
  onSent: () => void;
};

/** Tells school staff about a post, inside a sheet. */
export function ReportForm({ contentType, contentId, reportedUserId, onSent }: ReportFormProps) {
  const report = useMutation(api.moderation.reports.submit);
  const { showToast } = useToast();
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    try {
      await report({ contentType, contentId, reason: reason.trim(), reportedUserId });
      showToast({ title: "Report sent", body: "School staff will look at it.", tone: "success" });
      onSent();
    } catch (error) {
      showToast({ title: "Report not sent", body: errorMessage(error), tone: "warning" });
      setSending(false);
    }
  }

  return (
    <>
      <TextField
        accessibilityLabel="Reason for reporting"
        placeholder="What’s wrong with it?"
        value={reason}
        onChangeText={setReason}
        multiline
        style={{ minHeight: 96 }}
      />
      <Button title="Send report" disabled={!reason.trim()} loading={sending} onPress={() => void send()} />
    </>
  );
}
