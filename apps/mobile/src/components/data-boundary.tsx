import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { CircleOff, WifiOff } from "lucide-react-native";
import { pickNavigationLoadingFact } from "@ia/fun-facts";
import { Empty } from "@/components/ui/empty";
import { LoadingFact } from "@/components/ui/loading-fact";
import { SkeletonDetail, SkeletonRows } from "@/components/ui/skeleton";
import { useDisconnected } from "@/lib/connection";
import { spacing } from "@/lib/tokens";

/** Most pages load sooner than this, and a placeholder that only flashes is worse than none. */
const SHOW_AFTER_MS = 120;
/** By now the wait is noticeable, so say so and give something to read. */
const SLOW_AFTER_MS = 3_000;

/** The shape of the page that is coming, then a fact if it is slow to arrive. */
function LoadingPage({ children }: { children: ReactNode }) {
  const [fact] = useState(pickNavigationLoadingFact);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timeout = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timeout);
  }, []);
  return (
    <Animated.View
      entering={FadeIn.delay(SHOW_AFTER_MS).duration(150)}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={slow ? `Still loading. ${fact.text}` : "Loading"}
      style={{ width: "100%", gap: spacing.xl }}
    >
      {children}
      {slow ? (
        <View style={{ alignItems: "center" }}>
          <LoadingFact fact={fact} />
        </View>
      ) : null}
    </Animated.View>
  );
}

export function DataBoundary<T>({
  data,
  emptyTitle,
  missing,
  skeleton,
  children
}: {
  data: T | undefined | null;
  emptyTitle?: string;
  /** What to call the one thing this page is about, such as "club", when it can’t be opened. */
  missing?: string;
  /** The shape shown while loading. Rows for a list and a single card for one thing, unless set. */
  skeleton?: ReactNode;
  children: (data: NonNullable<T>) => ReactNode;
}) {
  const disconnected = useDisconnected();

  if (data === undefined && disconnected) {
    return <Empty icon={WifiOff} title="Can’t load this yet" body="It opens by itself once you’re connected." />;
  }
  if (data === undefined) {
    return <LoadingPage>{skeleton ?? (missing ? <SkeletonDetail /> : <SkeletonRows />)}</LoadingPage>;
  }
  if (data === null && missing) {
    return <Empty icon={CircleOff} title={`This ${missing} isn’t available`} body="It may have been removed, or your account can’t open it." />;
  }
  if (data === null || (Array.isArray(data) && data.length === 0)) {
    return <Empty phoenix title={emptyTitle ?? "Nothing here yet"} />;
  }
  try {
    return <>{children(data as NonNullable<T>)}</>;
  } catch {
    return <Empty title="Couldn’t load this" body="Try again." />;
  }
}
