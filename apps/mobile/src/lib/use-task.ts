import { useState } from "react";
import { useToast } from "@/components/ui";
import { errorMessage } from "@/lib/errors";

/** Runs one change at a time and says so when it fails. Resolves to whether it worked. */
export function useTask() {
  const { showToast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, failure: string, change: () => Promise<unknown>, success?: string) {
    if (busy) return false;
    setBusy(key);
    try {
      await change();
      if (success) showToast({ title: success, tone: "success" });
      return true;
    } catch (error) {
      showToast({ title: failure, body: errorMessage(error), tone: "warning" });
      return false;
    } finally {
      setBusy(null);
    }
  }

  /** For quick switches: several can be on their way at once. */
  function attempt(failure: string, change: () => Promise<unknown>) {
    void change().catch((error) => showToast({ title: failure, body: errorMessage(error), tone: "warning" }));
  }

  return { busy, run, attempt };
}
