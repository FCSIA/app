import { useState } from "react";
import { Alert, Linking } from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { Ban, Bell, LayoutList, Lock, LogOut, Palette, ShieldCheck, Trash2, UserPen } from "lucide-react-native";
import { Button, ListRow, RowGroup, Sheet, TextField, Txt, useToast } from "@/components/ui";
import { OnboardingEntry } from "@/features/onboarding/onboarding";
import { NewPasswordForm } from "@/features/profile/new-password-form";
import { useCurrentUser } from "@/lib/auth";
import { useConvex, useMutation } from "@/lib/convex-react";
import { errorMessage } from "@/lib/errors";
import { warning } from "@/lib/haptics";
import { signOut } from "@/lib/sign-out";
import { api } from "~/apps/convex/src/_generated/api";
import { MAX_PREFERRED_NAME_LENGTH } from "~/apps/shared/user-name";

/** The school's own policy. Apple requires a link to it inside the app. */
const PRIVACY_POLICY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;

/** Everything about your account, shown on your profile. */
export function SettingsSections() {
  const user = useCurrentUser();
  const convex = useConvex();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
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

  return (
    <>
      <RowGroup title="Settings">
        <ListRow icon={UserPen} title="Preferred name" value={user?.preferredName || undefined} onPress={() => setNameOpen(true)} />
        <ListRow icon={Palette} title="Appearance" onPress={() => router.push("/settings/theme")} />
        <ListRow icon={LayoutList} title="Home sections" onPress={() => router.push("/settings/home")} />
        <ListRow icon={Bell} title="Notifications" onPress={() => router.push("/settings/notifications")} />
        <ListRow icon={Lock} title="Password" onPress={() => setPasswordOpen(true)} />
        <ListRow icon={Ban} title="Blocked people" onPress={() => router.push("/settings/blocked")} />
        <OnboardingEntry />
      </RowGroup>

      <RowGroup title="Account">
        {PRIVACY_POLICY_URL ? <ListRow icon={ShieldCheck} title="Privacy policy" onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)} /> : null}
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
        {passwordOpen ? (
          <NewPasswordForm
            currentLabel="Current password"
            submitLabel="Change password"
            onChanged={() => {
              setPasswordOpen(false);
              showToast({ title: "Password updated", tone: "success" });
            }}
          />
        ) : null}
      </Sheet>
    </>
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
