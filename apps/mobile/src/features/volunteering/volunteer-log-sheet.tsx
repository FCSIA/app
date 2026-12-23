import { useEffect, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { format } from "date-fns";
import { Button, Empty, Sheet, Skeleton, TextField, Txt, useToast } from "@/components/ui";
import { ClubFormField } from "@/features/clubs/club-management-controls";
import { useCurrentUser } from "@/lib/auth";
import { authClient } from "@/lib/auth-client";
import { useMutation, useQuery } from "@/lib/convex-react";
import { convexSiteUrl } from "@/lib/env";
import { errorMessage } from "@/lib/errors";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { useClock } from "@/lib/clock";
import { api } from "~/apps/convex/src/_generated/api";
import type { Id } from "~/apps/convex/src/_generated/dataModel";
import { durationLabel, serviceDateLabel } from "~/apps/shared/volunteer-format";
import { VolunteerLoading, VolunteerStatus } from "./volunteer-log-list";

/** Proof photos are private, so the request carries the viewer's sign-in. */
function ProofPhoto({ logId, activity }: { logId: Id<"clubVolunteerLogs">; activity: string }) {
  const { color } = useTheme();
  const [token, setToken] = useState<string | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    authClient.convex.token().then(
      (result: { data?: { token?: string } | null }) => active && setToken(result.data?.token ?? null),
      () => active && setToken(null),
    );
    return () => {
      active = false;
    };
  }, []);
  if (failed || token === null) return <Empty title="The photo didn’t load" body="Close this and open it again." />;
  if (!token) return <Skeleton style={{ height: 220 }} />;
  return (
    <Image
      source={{
        uri: `${convexSiteUrl}/club-volunteer-proof?logId=${logId}`,
        headers: { Authorization: `Bearer ${token}` },
      }}
      cachePolicy="memory"
      contentFit="contain"
      accessibilityLabel={`Proof for ${activity}`}
      onError={() => setFailed(true)}
      style={{ height: 220, borderRadius: radii.sm, backgroundColor: color("muted") }}
    />
  );
}

export function VolunteerLogSheet({
  clubId,
  logId,
  canReview,
  onClose,
}: {
  clubId: Id<"clubs">;
  logId: Id<"clubVolunteerLogs"> | null;
  canReview: boolean;
  onClose: () => void;
}) {
  const user = useCurrentUser();
  const clock = useClock();
  const { showToast } = useToast();
  // The last entry stays on screen while the sheet slides away.
  const [shownId, setShownId] = useState(logId);
  if (logId && logId !== shownId) setShownId(logId);
  const log = useQuery(api.clubs.volunteering.getLog, shownId ? { clubId, logId: shownId } : "skip");
  const review = useMutation(api.clubs.volunteering.review);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"APPROVED" | "DECLINED" | null>(null);
  const reviewable = log?.status === "PENDING" && canReview && log.userId !== user?._id;

  function close() {
    if (busy) return;
    setNote("");
    setError("");
    onClose();
  }

  async function decide(decision: "APPROVED" | "DECLINED") {
    if (!log || busy) return;
    if (decision === "DECLINED" && !note.trim()) return setError("Add a reason before declining.");
    setBusy(decision);
    setError("");
    try {
      await review({ clubId, logId: log._id, decision, note });
      setNote("");
      onClose();
      showToast({ title: decision === "APPROVED" ? "Hours approved" : "Submission declined", tone: "success" });
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet open={logId !== null} onClose={close} title={log?.activity ?? "Volunteer submission"} snapPoints={["80%"]} scrollable>
      {log === undefined ? (
        <VolunteerLoading />
      ) : !log ? (
        <Empty title="This entry was removed" />
      ) : (
        <>
          <View style={{ gap: spacing.xs }}>
            <VolunteerStatus status={log.status} />
            <Txt>{log.studentName} · {serviceDateLabel(log.serviceDate)} · {durationLabel(log.minutes)}</Txt>
            <Txt variant="caption" tone="muted">Submitted {format(log.submittedAt, `MMM d, yyyy 'at' ${clock.pattern}`)}</Txt>
            {log.status !== "PENDING" ? (
              <Txt variant="caption" tone="muted">
                Reviewed by {log.reviewerName ?? "a former reviewer"}
                {log.reviewedAt ? ` ${format(log.reviewedAt, `MMM d, yyyy 'at' ${clock.pattern}`)}` : ""}
              </Txt>
            ) : null}
          </View>
          {log.reviewerNote ? (
            <View>
              <Txt variant="label">Reviewer note</Txt>
              <Txt>{log.reviewerNote}</Txt>
            </View>
          ) : null}
          {log.proofAvailable ? (
            <ProofPhoto key={log._id} logId={log._id} activity={log.activity} />
          ) : (
            <Empty title="The photo was removed" />
          )}
          {log.notes ? (
            <View>
              <Txt variant="label">Notes</Txt>
              <Txt>{log.notes}</Txt>
            </View>
          ) : null}
          {reviewable ? (
            <>
              <ClubFormField label="Review note" hint="Required when declining">
                <TextField
                  accessibilityLabel="Review note"
                  placeholder="The member can read this"
                  value={note}
                  maxLength={500}
                  multiline
                  editable={!busy}
                  onChangeText={(value) => {
                    setNote(value);
                    setError("");
                  }}
                  style={{ minHeight: 72 }}
                />
              </ClubFormField>
              {error ? <Txt accessibilityRole="alert" variant="caption" tone="destructive">{error}</Txt> : null}
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <Button title="Decline" variant="secondary" style={{ flex: 1 }} disabled={!!busy} loading={busy === "DECLINED"} onPress={() => void decide("DECLINED")} />
                <Button title="Approve" style={{ flex: 1 }} disabled={!!busy} loading={busy === "APPROVED"} onPress={() => void decide("APPROVED")} />
              </View>
            </>
          ) : null}
        </>
      )}
    </Sheet>
  );
}
