import { useState } from "react";
import { Button, PasswordField } from "@/components/ui";
import { ClubFormField, FieldProblem } from "@/features/clubs/club-management-controls";
import { useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { useFieldChecks } from "@/lib/use-field-checks";
import { api } from "~/apps/convex/src/_generated/api";
import { MIN_PASSWORD_LENGTH } from "~/apps/shared/limits";

/** Sets a new password, checking each box as it is finished. */
export function NewPasswordForm({ currentLabel, submitLabel, onChanged }: { currentLabel: string; submitLabel: string; onChanged: () => void }) {
  const changePassword = useMutation(api.users.auth.changePassword);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const { error, checkOnLeave, checkAll } = useFieldChecks({
    current: !current && `Enter your ${currentLabel.toLowerCase()}.`,
    next: next.length < MIN_PASSWORD_LENGTH && `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
    confirm: confirm !== next && "This doesn’t match the new password.",
  });

  async function submit() {
    if (saving || !checkAll()) return;
    setSaving(true);
    setProblem("");
    try {
      await changePassword({ currentPassword: current, newPassword: next });
      onChanged();
    } catch (cause) {
      setProblem(errorMessage(cause, "Password change failed."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <ClubFormField label={currentLabel} error={error("current")}>
        <PasswordField
          accessibilityLabel={currentLabel}
          autoComplete="current-password"
          state={error("current") ? "invalid" : "default"}
          value={current}
          onChangeText={(value) => {
            setCurrent(value);
            setProblem("");
          }}
        />
      </ClubFormField>
      <ClubFormField label="New password" hint={`At least ${MIN_PASSWORD_LENGTH} characters`} error={error("next")}>
        <PasswordField
          accessibilityLabel="New password"
          autoComplete="new-password"
          state={error("next") ? "invalid" : "default"}
          value={next}
          onChangeText={setNext}
          onBlur={checkOnLeave("next", next)}
        />
      </ClubFormField>
      <ClubFormField label="Confirm new password" error={error("confirm")}>
        <PasswordField
          accessibilityLabel="Confirm new password"
          autoComplete="new-password"
          state={error("confirm") ? "invalid" : "default"}
          value={confirm}
          onChangeText={setConfirm}
          onBlur={checkOnLeave("confirm", confirm)}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
        />
      </ClubFormField>
      {problem ? <FieldProblem>{problem}</FieldProblem> : null}
      <Button title={submitLabel} loading={saving} onPress={() => void submit()} />
    </>
  );
}
