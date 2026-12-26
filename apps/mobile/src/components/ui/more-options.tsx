import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react-native";
import { Button } from "@/components/ui/button";

/**
 * Keeps the parts of a form few people need out of the way until asked for.
 * It stays open after that, so nothing already filled in can be hidden.
 */
export function MoreOptions({ label = "More options", children }: { label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (open) return children;
  return (
    <Button
      title={label}
      icon={ChevronDown}
      variant="ghost"
      size="sm"
      inset={0}
      accessibilityState={{ expanded: false }}
      onPress={() => setOpen(true)}
      style={{ alignSelf: "flex-start" }}
    />
  );
}
