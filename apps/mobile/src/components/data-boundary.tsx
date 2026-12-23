import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { CircleOff, WifiOff } from "lucide-react-native";
import { pickNavigationLoadingFact } from "@ia/fun-facts";
import { Empty } from "@/components/ui/empty";
import { IaLoadingMark } from "@/components/ui/ia-loading-mark";
import { LoadingFact } from "@/components/ui/loading-fact";
import { useDisconnected } from "@/lib/connection";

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
  skeleton?: ReactNode;
  children: (data: NonNullable<T>) => ReactNode;
}) {
  const [fact] = useState(pickNavigationLoadingFact);
  const disconnected = useDisconnected();

  if (data === undefined && disconnected) {
    return <Empty icon={WifiOff} title="Can’t load this yet" body="It opens by itself once you’re connected." />;
  }
  if (data === undefined) {
    return (
      <>
        {skeleton ?? (
          <View style={{ minHeight: 240, paddingVertical: 64, alignItems: "center", justifyContent: "center", width: "100%", gap: 20 }}>
            <IaLoadingMark size="md" />
            <LoadingFact fact={fact} />
          </View>
        )}
      </>
    );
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
