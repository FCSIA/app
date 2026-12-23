import { useState } from "react";
import { Alert, Linking, View } from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { Ban, Bell, KeyRound, LayoutList, LogOut, Palette, ShieldCheck, Trash2, UserPen } from "lucide-react-native";
import { Screen } from "@/components/screen";
import { Button, ListRow, PasswordField as PasswordInput, RowGroup, Sheet, TextField, Txt, useToast } from "@/components/ui";
import { OnboardingEntry } from "@/features/onboarding/onboarding";
import { useCurrentUser } from "@/lib/auth";
import { useConvex, useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { warning } from "@/lib/haptics";
import { signOut } from "@/lib/sign-out";
import { spacing } from "@/lib/tokens";
import { api } from "~/apps/convex/src/_generated/api";
import { MIN_PASSWORD_LENGTH } from "~/apps/shared/limits";
import { MAX_PREFERRED_NAME_LENGTH } from "~/apps/shared/user-name";

/** The school's own policy. Apple requires a link to it inside the app. */
const PRIVACY_POLICY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;

export default function SettingsScreen() {
  const user = useCurrentUser();
  const convex = useConvex();
  const changePassword = useMutation(api.users.auth.changePassword);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const { showToast } = useToast();

  async function logout() {
    await warning();
    Alert.alert("Sign out?", "Drafts and saved routes on this phone are cleared.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          await signOut(convex);
        },
      },
    ]);
  }

  async function submitPassword() {
    if (!passwordForm.currentPassword || passwordForm.newPassword.length < MIN_PASSWORD_LENGTH || passwordForm.newPassword !== passwordForm.confirmPassword) return;
    try {
      await changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setPasswordOpen(false);
      showToast({ title: "Password updated", tone: "success" });
    } catch (error) {
      showToast({ title: "Password not changed", body: errorMessage(error) });
    }
  }

  return (
    <Screen title="Settings" contentContainerStyle={{ gap: spacing.xl }}>
      <RowGroup title="App">
        <ListRow icon={Palette} title="Appearance" onPress={() => router.push("/settings/theme")} />
        <ListRow icon={LayoutList} title="Home sections" onPress={() => router.push("/settings/home")} />
        <ListRow icon={Bell} title="Notifications" onPress={() => router.push("/settings/notifications")} />
        <OnboardingEntry />
      </RowGroup>

      <RowGroup title="Account">
        <ListRow icon={UserPen} title="Preferred name" value={user?.preferredName || undefined} onPress={() => setNameOpen(true)} />
        <ListRow icon={KeyRound} title="Password" onPress={() => setPasswordOpen(true)} />
        <ListRow icon={Ban} title="Blocked people" onPress={() => router.push("/settings/blocked")} />
        {PRIVACY_POLICY_URL ? <ListRow icon={ShieldCheck} title="Privacy policy" onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)} /> : null}
      </RowGroup>

      <RowGroup>
        <ListRow icon={LogOut} title="Sign out" trailing={null} onPress={logout} />
        <ListRow
          icon={Trash2}
          title="Delete account"
          destructive
          onPress={() => router.push("/settings/delete-account")}
        />
      </RowGroup>

      <Txt
        variant="caption"
        tone="muted"
        style={{ textAlign: "center" }}
        onLongPress={__DEV__ ? () => router.push("/design-system") : undefined}
      >
        IA App {Constants.expoConfig?.version}
      </Txt>

      <Sheet open={nameOpen} onClose={() => setNameOpen(false)} title="Preferred name">
        {user ? <PreferredNameSettings key={`${user._id}:${user.preferredName ?? ""}`} preferredName={user.preferredName} onSaved={() => setNameOpen(false)} /> : null}
      </Sheet>

      <Sheet open={passwordOpen} onClose={() => setPasswordOpen(false)} title="Change password">
        <PasswordField
          label="Current password"
          value={passwordForm.currentPassword}
          onChangeText={(currentPassword) => setPasswordForm((current) => ({ ...current, currentPassword }))}
        />
        <PasswordField
          label="New password"
          value={passwordForm.newPassword}
          onChangeText={(newPassword) => setPasswordForm((current) => ({ ...current, newPassword }))}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        />
        <PasswordField
          label="Confirm password"
          value={passwordForm.confirmPassword}
          onChangeText={(confirmPassword) => setPasswordForm((current) => ({ ...current, confirmPassword }))}
        />
        <Button
          title="Change password"
          disabled={!passwordForm.currentPassword || passwordForm.newPassword.length < MIN_PASSWORD_LENGTH || passwordForm.newPassword !== passwordForm.confirmPassword}
          onPress={() => void submitPassword()}
        />
      </Sheet>
    </Screen>
  );
}

function PreferredNameSettings({ preferredName, onSaved }: { preferredName?: string; onSaved: () => void }) {
  const [value, setValue] = useState(preferredName ?? "");
  const [saving, setSaving] = useState(false);
  const update = useMutation(api.users.me.updatePreferredName);
  const { showToast } = useToast();

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      const updated = await update({ preferredName: value });
      setValue(updated.preferredName ?? "");
      showToast({ title: updated.preferredName ? "Preferred name saved" : "Using your regular name", tone: "success" });
      onSaved();
    } catch (error) {
      showToast({ title: "Name wasn’t saved", body: errorMessage(error), tone: "warning" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <TextField
        accessibilityLabel="Preferred name (optional)"
        placeholder="Optional"
        value={value}
        onChangeText={setValue}
        maxLength={MAX_PREFERRED_NAME_LENGTH}
        editable={!saving}
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      <Txt variant="caption" tone="muted">
        People see this instead of your first name. Leave it blank to go back.
      </Txt>
      <Button title="Save" loading={saving} disabled={value === (preferredName ?? "")} onPress={() => void save()} />
    </>
  );
}

function PasswordField({ label, hint, value, onChangeText }: { label: string; hint?: string; value: string; onChangeText: (value: string) => void }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }}>
        <Txt variant="label">{label}</Txt>
        {hint ? <Txt variant="caption" tone="muted">{hint}</Txt> : null}
      </View>
      <PasswordInput accessibilityLabel={label} value={value} onChangeText={onChangeText} />
    </View>
  );
}
