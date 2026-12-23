import { errorMessage } from "@/lib/errors";
import { useState } from "react";
import { router } from "expo-router";
import { useMutation } from "@/lib/convex-react";
import { FormScreen } from "@/components/screen";
import { Button, Field, PasswordField, Txt } from "@/components/ui";
import { api } from "~/apps/convex/src/_generated/api";
import { MIN_PASSWORD_LENGTH } from "~/apps/shared/limits";

export default function ForcedPasswordChangeScreen() {
  const changePassword = useMutation(api.users.auth.changePassword);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setPending(true);
    try {
      await changePassword({ currentPassword, newPassword });
      router.replace("/dashboard");
    } catch (cause) {
      setError(errorMessage(cause, "Password change failed."));
    } finally {
      setPending(false);
    }
  }

  return (
    <FormScreen title="Change your password">
      <Txt variant="body" tone="muted">
        Replace your temporary password before using the app.
      </Txt>
      <Field.Root>
        <Field.Label required>Temporary password</Field.Label>
        <PasswordField
          value={currentPassword}
          onChangeText={setCurrentPassword}
          autoComplete="current-password"
          accessibilityLabel="Temporary password"
        />
      </Field.Root>
      <Field.Root>
        <Field.Label required>New password</Field.Label>
        <PasswordField
          value={newPassword}
          onChangeText={setNewPassword}
          autoComplete="new-password"
          accessibilityLabel="New password"
        />
        <Field.Description>{`Use at least ${MIN_PASSWORD_LENGTH} characters.`}</Field.Description>
      </Field.Root>
      <Field.Root>
        <Field.Label required>Confirm new password</Field.Label>
        <PasswordField
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          autoComplete="new-password"
          accessibilityLabel="Confirm new password"
        />
        {error ? <Field.Error>{error}</Field.Error> : null}
      </Field.Root>
      <Button
        title="Save password"
        loading={pending}
        disabled={pending}
        onPress={() => void submit()}
      />
    </FormScreen>
  );
}
