import { badgeColors } from "@ia/design-tokens";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { CircleAlert, CircleCheck, X } from "lucide-react-native";
import Animated, {
  FadeInDown,
  FadeOutUp,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Txt } from "@/components/ui/typography";
import { spring } from "@/lib/motion";
import { useTheme } from "@/lib/theme";
import { radii, spacing } from "@/lib/tokens";

type Toast = {
  id: number;
  title: string;
  body?: string;
  tone?: "default" | "success" | "warning";
};

/** The window position of the button a hint belongs to. */
type HintAnchor = { centerX: number; top: number; bottom: number };

type ToastContextValue = {
  /** Names an icon in a small label beside it, for a moment. */
  showHint: (label: string, anchor: HintAnchor) => void;
  showToast: (toast: Omit<Toast, "id">) => void;
};

const HINT_MS = 1600;
const HINT_HEIGHT = 32;

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const [hint, setHint] = useState<{ label: string; anchor: HintAnchor } | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const showHint = useCallback((label: string, anchor: HintAnchor) => {
    clearTimeout(hintTimer.current);
    setHint({ label, anchor });
    hintTimer.current = setTimeout(() => setHint(null), HINT_MS);
  }, []);
  useEffect(() => () => clearTimeout(hintTimer.current), []);

  const dismissToast = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((toast: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    // Two at most, so a run of quick actions never covers the page.
    setToasts((current) => [...current.slice(-1), { id, ...toast }]);
    // iPhone ignores accessibilityLiveRegion, so VoiceOver has to be told.
    AccessibilityInfo.announceForAccessibility([toast.title, toast.body].filter(Boolean).join(". "));
    timers.current.set(id, setTimeout(() => dismissToast(id), toast.body ? 5000 : 3200));
  }, [dismissToast]);

  useEffect(() => () => {
    for (const timer of timers.current.values()) clearTimeout(timer);
    timers.current.clear();
  }, []);

  const value = useMemo(() => ({ showHint, showToast }), [showHint, showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          left: spacing.lg,
          right: spacing.lg,
          // Below the 44-point top bar and a row of tabs, so both stay usable.
          top: insets.top + 106,
          gap: spacing.sm,
        }}
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </View>
      {hint ? <Hint key={`${hint.label}-${hint.anchor.centerX}`} {...hint} minTop={insets.top} /> : null}
    </ToastContext.Provider>
  );
}

function Hint({ label, anchor, minTop }: { label: string; anchor: HintAnchor; minTop: number }) {
  const { color } = useTheme();
  const screen = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const above = anchor.top - HINT_HEIGHT - spacing.sm;
  return (
    <View
      pointerEvents="none"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        position: "absolute",
        top: above < minTop ? anchor.bottom + spacing.sm : above,
        // Centered on the icon, but never past the edge of the screen.
        left: Math.max(spacing.sm, Math.min(anchor.centerX - width / 2, screen.width - width - spacing.sm)),
        opacity: width ? 1 : 0,
        minHeight: HINT_HEIGHT,
        justifyContent: "center",
        paddingHorizontal: spacing.md,
        borderRadius: radii.pill,
        backgroundColor: color("foreground"),
      }}
    >
      <Txt variant="caption" numberOfLines={1} style={{ color: color("background"), fontWeight: "600" }}>{label}</Txt>
    </View>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const { color } = useTheme();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const translateX = useSharedValue(0);
  const Icon = toast.tone === "success" ? CircleCheck : toast.tone === "warning" ? CircleAlert : null;

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-16, 16])
    .onUpdate((event) => {
      translateX.value = event.translationX;
    })
    .onEnd((event) => {
      const shouldDismiss = Math.abs(event.translationX) > 72 || Math.abs(event.velocityX) > 700;
      if (!shouldDismiss) {
        translateX.value = reduceMotion ? 0 : withSpring(0, spring);
        return;
      }

      if (reduceMotion) {
        scheduleOnRN(onDismiss, toast.id);
        return;
      }

      const direction = Math.sign(event.translationX || event.velocityX) || 1;
      translateX.value = withTiming(direction * width, { duration: 160 }, (finished) => {
        if (finished) scheduleOnRN(onDismiss, toast.id);
      });
    });

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(translateX.value), [0, Math.max(120, width * 0.45)], [1, 0.25], "clamp"),
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.duration(180)}
        exiting={reduceMotion ? undefined : FadeOutUp.duration(160)}
      >
        <Animated.View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[
            {
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: color("border"),
              backgroundColor: color("secondary"),
              paddingLeft: spacing.md,
              paddingVertical: toast.body ? 6 : 0,
              shadowColor: "#000",
              shadowOpacity: 0.3,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 4 },
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
            },
            animatedStyle,
          ]}
        >
        {Icon ? <Icon size={20} color={toast.tone === "success" ? badgeColors.green : color("destructive")} strokeWidth={1.75} /> : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label">
            {toast.title}
          </Txt>
          {toast.body ? (
            <Txt variant="caption" tone="muted">
              {toast.body}
            </Txt>
          ) : null}
        </View>
        <Pressable
          accessibilityLabel="Dismiss notification"
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => onDismiss(toast.id)}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <X color={color("mutedForeground")} size={18} strokeWidth={1.75} />
        </Pressable>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within ToastProvider.");
  return context;
}
