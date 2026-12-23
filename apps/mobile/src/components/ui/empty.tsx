import { Image, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { Txt } from "@/components/ui/typography";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

const PHOENIX = require("../../../assets/phoenix.png");

type EmptyProps = {
  title: string;
  body?: string;
  icon?: LucideIcon;
  /** The school's phoenix, for a page that has nothing in it yet. Searches and problems use an icon instead. */
  phoenix?: boolean;
  action?: React.ReactNode;
};

export function Empty({ title, body, icon: Icon, phoenix, action }: EmptyProps) {
  const { color } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: spacing["2xl"], paddingHorizontal: spacing.xl, gap: spacing.sm }}>
      {phoenix ? (
        <Image source={PHOENIX} accessible={false} style={{ width: 104, height: 104, marginBottom: spacing.xs }} />
      ) : Icon ? (
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: radii.pill,
            marginBottom: spacing.sm,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: color("secondary"),
          }}
        >
          <Icon size={28} color={color("foreground")} strokeWidth={1.75} />
        </View>
      ) : null}
      <Txt variant="section" style={{ textAlign: "center" }}>
        {title}
      </Txt>
      {body ? (
        <Txt style={{ textAlign: "center" }}>
          {body}
        </Txt>
      ) : null}
      {action ? <View style={{ marginTop: spacing.md }}>{action}</View> : null}
    </View>
  );
}
