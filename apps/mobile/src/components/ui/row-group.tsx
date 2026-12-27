import { Children, Fragment, createContext, use, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Card } from "@/components/ui/card";
import { useSheetInput } from "@/components/ui/sheet-input-context";
import { Txt } from "@/components/ui/typography";
import { useTheme } from "@/lib/theme";
import { layout, rowInset } from "@/lib/tokens";

/** Whether a row sits in a shared card, so it does not draw one of its own. */
const RowGroupContext = createContext(false);

export function useInRowGroup() {
  return use(RowGroupContext);
}

/** Rows joined into one rounded card with thin lines between them, like the phone's own Settings. */
export function RowGroup({ title, action, note, inset = rowInset(), children }: {
  title?: string;
  /** A button across from the title. */
  action?: ReactNode;
  /** Small print under the card. */
  note?: string;
  /** Where the lines between rows start, to line up with the text. */
  inset?: number;
  children: ReactNode;
}) {
  const { color } = useTheme();
  // A sheet is already a card, so its rows line up with the sheet’s own text.
  const inSheet = useSheetInput();
  const rows = Children.toArray(children);
  return (
    <View style={{ gap: layout.groupGap }}>
      {title ? (
        <View style={{ minHeight: action ? 36 : undefined, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Txt variant="section" accessibilityRole="header">{title}</Txt>
          {action ? <View>{action}</View> : null}
        </View>
      ) : null}
      <Card style={{ padding: 0, overflow: "hidden", ...(inSheet ? { marginHorizontal: -layout.cardPadding, borderRadius: 0, borderWidth: 0, boxShadow: undefined } : null) }}>
        <RowGroupContext value={true}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 ? <View style={{ height: StyleSheet.hairlineWidth, marginLeft: inset, marginRight: layout.cardPadding, backgroundColor: color("border") }} /> : null}
            {row}
          </Fragment>
        ))}
        </RowGroupContext>
      </Card>
      {note ? <Txt variant="caption" tone="muted">{note}</Txt> : null}
    </View>
  );
}
