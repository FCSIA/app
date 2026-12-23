import { useState } from "react";
import { Button, Sheet, TextField } from "@/components/ui";

/** Asks for one short name, such as a new group's. */
export function NameSheet({
  open,
  title,
  label = "Group name",
  placeholder = label,
  submitLabel,
  initialName = "",
  maxLength = 60,
  autoCapitalize,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  label?: string;
  placeholder?: string;
  submitLabel: string;
  maxLength?: number;
  autoCapitalize?: "none";
  initialName?: string;
  /** Resolves to true once the name is saved. */
  onSubmit: (name: string) => Promise<boolean>;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {open ? <NameForm label={label} placeholder={placeholder} maxLength={maxLength} autoCapitalize={autoCapitalize} initialName={initialName} submitLabel={submitLabel} onSubmit={onSubmit} onClose={onClose} /> : null}
    </Sheet>
  );
}

function NameForm({
  label,
  placeholder,
  maxLength,
  autoCapitalize,
  initialName,
  submitLabel,
  onSubmit,
  onClose,
}: {
  label: string;
  placeholder: string;
  maxLength: number;
  autoCapitalize?: "none";
  initialName: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!name.trim() || saving) return;
    setSaving(true);
    if (await onSubmit(name.trim())) onClose();
    else setSaving(false);
  }

  return (
    <>
      <TextField accessibilityLabel={label} placeholder={placeholder} autoFocus autoCapitalize={autoCapitalize} maxLength={maxLength} value={name} onChangeText={setName} onSubmitEditing={() => void submit()} returnKeyType="done" />
      <Button title={submitLabel} disabled={!name.trim()} loading={saving} onPress={() => void submit()} />
    </>
  );
}
