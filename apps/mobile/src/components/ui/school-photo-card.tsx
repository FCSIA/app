import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { Card } from "@/components/ui/card";
import { DarkSurface, useTheme } from "@/lib/theme";
import { layout, radii } from "@/lib/tokens";

// The front of the school, graded from the website's sign-in photo
// (apps/web/public/images/login-campus-columns.webp) down to the dark theme's own
// background, so text over its lower half needs nothing behind it.
const SCHOOL = require("../../../assets/school-front.jpg");

/** A card with the school behind it, for the one thing on a page that matters most. Always dark. */
export function SchoolPhotoCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { name, cardShadow } = useTheme();
  // Text over a picture is what high contrast is there to avoid, and without one there is no height to keep.
  if (name === "high-contrast") return <Card style={[style, { minHeight: 0 }]}>{children}</Card>;
  return (
    <DarkSurface>
      <View style={[{ borderRadius: radii.lg, borderCurve: "continuous", overflow: "hidden", justifyContent: "flex-end", padding: layout.cardPadding, backgroundColor: "#0d1015", boxShadow: cardShadow }, style]}>
        <Image source={SCHOOL} contentFit="cover" contentPosition="top" accessible={false} style={[StyleSheet.absoluteFill, { opacity: 0.48 }]} />
        {children}
      </View>
    </DarkSurface>
  );
}
