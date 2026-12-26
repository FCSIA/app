import { useState } from "react";
import { AccessibilityInfo } from "react-native";

type Problems<Key extends string> = Partial<Record<Key, string | null | false>>;

/**
 * Shows what is wrong with a field beside that field, and only once the person
 * is done with it: leaving a filled-in field checks it, and trying to send
 * checks everything. A message goes away as soon as its problem is fixed.
 */
export function useFieldChecks<Key extends string>(problems: Problems<Key>) {
  const [checked, setChecked] = useState<ReadonlySet<Key>>(() => new Set());
  const check = (...keys: Key[]) => setChecked((current) => new Set([...current, ...keys]));

  return {
    error: (key: Key): string | undefined => (checked.has(key) ? problems[key] || undefined : undefined),
    /** For a field’s `onBlur`. Passing by an empty field is not a mistake. */
    checkOnLeave: (key: Key, value: string) => () => {
      if (value.trim()) check(key);
    },
    /** Checks every field and returns whether they are all fine. */
    checkAll: () => {
      const failing = (Object.keys(problems) as Key[]).filter((key) => problems[key]);
      check(...failing);
      if (failing[0]) AccessibilityInfo.announceForAccessibility(problems[failing[0]] as string);
      return !failing.length;
    },
    reset: () => setChecked(new Set()),
  };
}
