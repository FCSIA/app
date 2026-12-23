import { useState } from "react";
import { Alert, View } from "react-native";
import { format } from "date-fns";
import { DataBoundary } from "@/components/data-boundary";
import { Screen } from "@/components/screen";
import { Button, Card, Txt, useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { warning } from "@/lib/haptics";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";

export default function DeleteAccountScreen() {
  const request = useQuery(api.users.safety.myDeletionRequest, {});
  const requestDeletion = useMutation(api.users.safety.requestDeletion);
  const cancelRequest = useMutation(api.users.safety.cancelDeletionRequest);
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  async function run(task: () => Promise<unknown>, done: string, problem: string) {
    setSaving(true);
    try {
      await task();
      showToast({ title: done, tone: "success" });
    } catch (error) {
      showToast({ title: problem, body: errorMessage(error), tone: "warning" });
    } finally {
      setSaving(false);
    }
  }

  function confirm() {
    void warning();
    Alert.alert("Ask to delete your account?", "School staff will get your request. You can cancel it until they delete the account.", [
      { text: "Keep my account", style: "cancel" },
      {
        text: "Send request",
        style: "destructive",
        onPress: () => void run(() => requestDeletion({}), "Request sent", "Request wasn’t sent"),
      },
    ]);
  }

  return (
    <Screen title="Delete account">
      <DataBoundary data={request === undefined ? undefined : { request }}>
        {({ request: sent }) => (
          <View style={{ gap: spacing.lg }}>
            <Card style={{ gap: spacing.md, padding: spacing.lg }}>
              <Txt variant="section">{sent ? "Your request was sent" : "What gets deleted"}</Txt>
              <Txt>
                {sent
                  ? `You asked on ${format(sent.requestedAt, "MMMM d")}. School staff will delete your account. Until then, everything keeps working.`
                  : "Your sign-in, profile and photo are deleted for good. This can’t be undone."}
              </Txt>
              <Txt>
                Your school made this account, so school staff finish deleting it. Messages you sent in clubs and school records such as attendance may stay.
              </Txt>
            </Card>
            {sent ? (
              <Button title="Cancel my request" variant="secondary" loading={saving} onPress={() => void run(() => cancelRequest({}), "Request cancelled", "Request wasn’t cancelled")} />
            ) : (
              <Button title="Ask to delete my account" variant="secondary" loading={saving} onPress={confirm} />
            )}
          </View>
        )}
      </DataBoundary>
    </Screen>
  );
}
