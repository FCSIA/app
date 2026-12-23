import { Component, type ErrorInfo, type ReactNode } from "react";
import { View } from "react-native";
import { router, type ErrorBoundaryProps } from "expo-router";
import { Button, Txt } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { spacing } from "@/lib/tokens";

type State = { error: Error | null };

export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep student data out of logs/crash payloads. Add sanitized Sentry here when configured.
    if (__DEV__) {
      console.error("[AppErrorBoundary]", error.message, info.componentStack);
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <ErrorFallback onRetry={() => this.setState({ error: null })} />;
  }
}

/** Contains a failure to the page it happened on, so the rest of the app keeps working. */
export function ScreenErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <ErrorFallback onRetry={() => void retry()} onHome={() => router.replace("/dashboard")} />;
}

function ErrorFallback({ onRetry, onHome }: { onRetry: () => void; onHome?: () => void }) {
  const { color } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.md,
        padding: spacing.xl,
        backgroundColor: color("background"),
      }}
    >
      <Txt variant="title" style={{ textAlign: "center" }}>{onHome ? "This page didn’t load" : "Something went wrong"}</Txt>
      {onHome ? null : <Txt style={{ maxWidth: 360, textAlign: "center" }}>If this keeps happening, close the app and open it again.</Txt>}
      <Button title="Try again" variant="secondary" onPress={onRetry} />
      {onHome ? <Button title="Go to Home" variant="ghost" onPress={onHome} /> : null}
    </View>
  );
}
