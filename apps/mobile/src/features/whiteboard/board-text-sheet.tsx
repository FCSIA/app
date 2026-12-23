import { useState } from "react";
import { Text, View } from "react-native";
import { Button, Sheet, TextField } from "@/components/ui";
import { spacing } from "@/lib/tokens";

export type TextSize = { width: number; height: number };

/** Writes or edits one piece of text. Saving it empty removes it. */
export function BoardTextSheet({
  initialText,
  fontSize,
  lineHeight,
  onClose,
  onSave,
}: {
  /** Null while closed. */
  initialText: string | null;
  fontSize: number;
  lineHeight: number;
  onClose: () => void;
  onSave: (text: string, size: TextSize) => void;
}) {
  return (
    <Sheet open={initialText !== null} onClose={onClose} title={initialText ? "Edit text" : "Add text"}>
      {initialText !== null ? (
        <TextForm initialText={initialText} fontSize={fontSize} lineHeight={lineHeight} onSave={onSave} />
      ) : null}
    </Sheet>
  );
}

function TextForm({
  initialText,
  fontSize,
  lineHeight,
  onSave,
}: {
  initialText: string;
  fontSize: number;
  lineHeight: number;
  onSave: (text: string, size: TextSize) => void;
}) {
  const [text, setText] = useState(initialText);
  // Set on save: the text is measured once at board size before it is stored,
  // because the website draws it inside exactly that box.
  const [measuring, setMeasuring] = useState<string | null>(null);
  const trimmed = text.replace(/\s+$/, "");

  return (
    <View style={{ gap: spacing.md }}>
      <TextField autoFocus multiline accessibilityLabel="Text" placeholder="Type something" value={text} onChangeText={setText} maxLength={2_000} />
      <Button
        title={initialText ? "Save" : "Add"}
        disabled={!trimmed && !initialText}
        loading={measuring !== null}
        onPress={() => (trimmed ? setMeasuring(trimmed) : onSave("", { width: 0, height: 0 }))}
      />
      {measuring !== null ? (
        <View accessibilityElementsHidden style={{ position: "absolute", width: 20_000, opacity: 0 }}>
          <Text
            allowFontScaling={false}
            style={{ alignSelf: "flex-start", fontFamily: "Helvetica", fontSize }}
            onTextLayout={({ nativeEvent: { lines } }) =>
              onSave(measuring, {
                width: Math.ceil(Math.max(...lines.map((line) => line.width))) + 2,
                height: measuring.split("\n").length * fontSize * lineHeight,
              })
            }
          >
            {measuring}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
