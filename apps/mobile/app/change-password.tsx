import { router } from "expo-router";
import { FormScreen } from "@/components/screen";
import { Txt } from "@/components/ui";
import { NewPasswordForm } from "@/features/profile/new-password-form";

export default function ForcedPasswordChangeScreen() {
  return (
    <FormScreen title="Change your password">
      <Txt variant="body" tone="muted">
        Replace your temporary password before using the app.
      </Txt>
      <NewPasswordForm currentLabel="Temporary password" submitLabel="Save password" onChanged={() => router.replace("/dashboard")} />
    </FormScreen>
  );
}
