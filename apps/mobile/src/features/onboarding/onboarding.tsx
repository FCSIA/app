import { useEffect, useRef, useState } from "react";
import { DeviceEventEmitter, StyleSheet, View } from "react-native";
import { router, usePathname, type Href } from "expo-router";
import { useMutation, useQuery } from "@/lib/convex-react";
import { useLiveCurrentUser } from "@/lib/auth";
import { ChevronDown, ChevronRight, Circle, CircleCheck, CircleMinus, ListChecks } from "lucide-react-native";
import {
  Button,
  Card,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ListRow,
  Progress,
  Sheet,
  Txt,
} from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";
import { badgeColors } from "@ia/design-tokens";
import { api } from "~/apps/convex/src/_generated/api";
import {
  onboardingSteps,
  onboardingSaveError,
  type OnboardingDecision,
  type OnboardingStepId,
} from "~/apps/shared/onboarding";

const OPEN_SETUP = "ia:open-setup";
export function OnboardingEntry() {
  return (
    <ListRow
      icon={ListChecks}
      title="Set up IA App"
      onPress={() => DeviceEventEmitter.emit(OPEN_SETUP)}
    />
  );
}

/** The way back into unfinished setup, on Home where it covers nothing. */
export function OnboardingCard() {
  const user = useLiveCurrentUser();
  const { color } = useTheme();
  const status = useQuery(
    api.onboarding.setup.get,
    user && !user.mustResetPassword ? {} : "skip",
  );
  if (!status || (status.phase !== "invited" && status.phase !== "active")) return null;

  return (
    <Card onPress={() => DeviceEventEmitter.emit(OPEN_SETUP)} style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Txt variant="label" style={{ flex: 1 }}>Finish setting up your app</Txt>
        <Txt variant="caption" tone="muted">{status.resolved} of {status.total}</Txt>
        <ChevronRight size={16} color={color("mutedForeground")} strokeWidth={1.75} />
      </View>
      <Progress value={(status.resolved / status.total) * 100} />
    </Card>
  );
}

export function Onboarding() {
  const user = useLiveCurrentUser();
  const pathname = usePathname();
  const status = useQuery(
    api.onboarding.setup.get,
    user && !user.mustResetPassword ? {} : "skip",
  );
  const start = useMutation(api.onboarding.setup.start);
  const later = useMutation(api.onboarding.setup.later);
  const { color, cardBorder, cardShadow } = useTheme();
  const [expanded, setExpanded] = useState("");
  const decide = useMutation(api.onboarding.setup.decide);
  const finish = useMutation(api.onboarding.setup.finish);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(OPEN_SETUP, () =>
      openRef.current(),
    );
    return () => {
      subscription.remove();
    };
  }, []);

  async function save(action: () => Promise<unknown>, close = false) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await action();
      if (close) setOpen(false);
      return true;
    } catch (cause) {
      setError(onboardingSaveError(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  function openSetup() {
    if (!status) return;
    setError("");
    setExpanded(status.steps.find((s) => s.state === "pending")?.id ?? "");
    setOpen(true);
    // Opening setup is the explicit choice to start or resume it.
    if (status.phase !== "active" && status.phase !== "completed")
      void save(() => start());
  }
  const openRef = useRef(openSetup);
  useEffect(() => {
    openRef.current = openSetup;
  });

  async function resolve(step: OnboardingStepId, decision: OnboardingDecision) {
    if (!status || !(await save(() => decide({ step, decision })))) return;
    const order = status.steps.map((s) => s.id);
    const from = order.indexOf(step);
    const next = [...order.slice(from + 1), ...order.slice(0, from)].find(
      (id) => status.steps.find((s) => s.id === id)?.state === "pending",
    );
    setExpanded(next ?? "");
  }
  if (
    !user ||
    user.mustResetPassword ||
    !status ||
    pathname === "/login" ||
    pathname === "/change-password"
  )
    return null;
  return (
    <>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Set up IA App"
        scrollable
        snapPoints={["90%"]}
      >
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: spacing.md }}>
            <Progress value={status.total ? (status.resolved / status.total) * 100 : 100} />
            <Txt variant="caption" tone="muted" accessibilityLiveRegion="polite">
              {status.phase !== "completed"
                ? `${status.resolved} of ${status.total} done`
                : status.resolved === status.total
                  ? "You’re all set"
                  : "New steps for your role"}
            </Txt>
          </View>
          <View style={{ borderRadius: radii.lg, borderWidth: cardBorder, boxShadow: cardShadow, borderColor: color("border"), backgroundColor: color("card"), paddingHorizontal: spacing.lg }}>
            {onboardingSteps(user.roles).map((step, index) => {
              const state = status.steps.find((item) => item.id === step.id)?.state ?? "pending";
              const isOpen = expanded === step.id;
              const editable = status.phase === "active" || status.phase === "completed";
              const StateIcon = state === "done" ? CircleCheck : state === "skipped" ? CircleMinus : Circle;
              return (
                <Collapsible
                  key={step.id}
                  open={isOpen}
                  onOpenChange={(next) => setExpanded(next ? step.id : "")}
                  style={{ borderTopWidth: index ? StyleSheet.hairlineWidth : 0, borderTopColor: color("border") }}
                >
                  <CollapsibleTrigger
                    accessibilityLabel={`${step.title}, ${state === "pending" ? "to do" : state}`}
                    style={{ minHeight: 52, gap: spacing.md }}
                  >
                    <StateIcon size={21} color={state === "done" ? badgeColors.green : color("mutedForeground")} strokeWidth={1.75} />
                    <Txt tone={state === "pending" ? undefined : "muted"} style={{ flex: 1, fontWeight: isOpen ? "600" : "400" }}>
                      {step.title}
                    </Txt>
                    {isOpen ? null : <ChevronDown size={16} color={color("mutedForeground")} strokeWidth={1.75} />}
                  </CollapsibleTrigger>
                  <CollapsibleContent style={{ gap: spacing.md, paddingLeft: 21 + spacing.md, paddingBottom: spacing.lg }}>
                    <Txt variant="caption" tone="muted">{step.description}</Txt>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
                      <Button
                        title={step.action}
                        size="sm"
                        variant={state === "pending" ? "primary" : "tertiary"}
                        onPress={() => {
                          setOpen(false);
                          router.push(step.native as Href);
                        }}
                      />
                      {state === "pending" ? (
                        <>
                          <Button
                            title={step.confirmation}
                            size="sm"
                            variant="tertiary"
                            disabled={busy || !editable}
                            onPress={() => resolve(step.id, "done")}
                          />
                          <Button
                            title="Skip"
                            accessibilityLabel={`Skip ${step.title.toLowerCase()}`}
                            size="sm"
                            variant="ghost"
                            disabled={busy || !editable}
                            onPress={() => resolve(step.id, "skipped")}
                          />
                        </>
                      ) : null}
                    </View>
                  </CollapsibleContent>
                </Collapsible>
              );
            })}
          </View>
          {error ? (
            <Txt tone="destructive" accessibilityRole="alert">
              {error}
            </Txt>
          ) : null}
          {status.phase === "active" ? (
            status.resolved === status.total ? (
              <Button title="Finish setup" loading={busy} onPress={() => save(() => finish(), true)} />
            ) : null
          ) : status.phase === "completed" ? (
            <Button title="Done" onPress={() => setOpen(false)} />
          ) : (
            <Button
              title={error ? "Try again" : "Start setup"}
              loading={busy}
              onPress={() => save(() => start())}
            />
          )}
          {status.phase !== "completed" ? (
            <Button
              title="Later"
              variant="ghost"
              disabled={busy}
              onPress={() => save(() => later(), true)}
            />
          ) : null}
        </View>
      </Sheet>
    </>
  );
}
