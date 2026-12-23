import { useEffect, useState, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useLiveCurrentUser } from "@/lib/auth";
import { useConvexAuth } from "@/lib/convex-react";

const ICON = require("../../assets/ia-orbit-dark.png");
/** The icon with the phoenix taken out, and the phoenix by itself. */
const EMPTY_ICON = require("../../assets/launch-tile.png");
const PHOENIX = require("../../assets/launch-phoenix.png");
/**
 * The phoenix turning to face the viewer, flying at them beak first, then
 * soaring up over them in a wide arc. Each sheet reads left to right, top to bottom:
 * a small one while the phoenix is far away, and a sharper one once it is close.
 */
const FAR = { source: require("../../assets/launch-flight-far.png"), from: 340, to: 623, frames: 18 };
const NEAR = { source: require("../../assets/launch-flight-near.png"), from: 640, to: 1_340, frames: 42 };
const SHEET_COLUMNS = 6;
const SHEETS_CHANGE = 631;
const GLOW = require("../../assets/launch-glow.png");
const LIGHT = require("../../assets/launch-light.png");
const BACKGROUND = "#0d1015";

/** Small, so the icon reads as further away than the phoenix that leaves it. */
const ICON_SIZE = 84;
const ICON_BOTTOM = 72;
/** Where the phoenix sits in the icon, from assets/ia-orbit.icon/icon.json (a 1024 point canvas). */
const PERCHED_SIZE = ((3691 * 0.48) / 1024) * ICON_SIZE;
const PERCH_X = (360.15 / 1024) * ICON_SIZE;
const PERCH_Y = (-28.13 / 1024) * ICON_SIZE;
/** Tucked in the middle of the icon, whole, just before it bursts out. */
const TUCKED_SIZE = ICON_SIZE * 0.795;
const TUCKED_Y = ICON_SIZE * 0.15;
/** The phoenix's own width and lowest feather, as fractions of its square image. */
const WINGSPAN = 0.72;
const TAIL = 0.42;
/** Rounded like the phone's own screen while the app rises. */
const CORNER = 44;

/** Moments in the animation, in milliseconds. Each move starts before the last one ends, so it never stops. */
const ICON_IN = 200;
const DUCK = 110;
const BURST = 195;
const CLEAR = 405;
/** When the phoenix is right in front of the viewer. */
const CLOSE = 800;
const GONE = 1_330;
const RISE = 980;
const TOTAL_MS = 1_640;
/** The longest to hold for the first page, so that loading it does not make the flight stutter. */
const MAX_WAIT_MS = 800;

/**
 * Plays once each time the app starts. The icon shoots in at the bottom, set
 * back. The phoenix bursts out through its top, turns and flies straight at the
 * viewer while the icon falls away behind it, then pulls up and off the screen
 * with the app right behind.
 */
export function LaunchAnimation({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const [finished, setFinished] = useState(false);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(0);
  const { width, height } = useWindowDimensions();
  const iconY = height - ICON_BOTTOM - ICON_SIZE / 2;
  const iconTop = iconY - ICON_SIZE / 2;
  /** Laid out at full size and scaled down, so it stays sharp when it is largest. */
  const fullSize = Math.min((width * 1.12) / WINGSPAN, height * 0.8);
  const clock = useSharedValue(0);

  useEffect(() => {
    // Never leave someone on the launch image if the artwork fails to load.
    const timer = setTimeout(() => setReady(true), 2_500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (loaded >= 3) setReady(true);
  }, [loaded]);

  // Opening the first page is heavy enough to stutter the flight, so let it finish first.
  const { isLoading, isAuthenticated } = useConvexAuth();
  const user = useLiveCurrentUser();
  const pageKnown = !isLoading && (!isAuthenticated || user !== undefined);
  const [pageOpened, setPageOpened] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setPageOpened(true), pageKnown ? 120 : MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, [pageKnown]);

  useEffect(() => {
    if (!ready || !pageOpened) return;
    SplashScreen.hideAsync().catch(() => {});
    const done = (completed?: boolean) => {
      "worklet";
      if (completed) runOnJS(setFinished)(true);
    };
    clock.value = reduceMotion
      ? withDelay(250, withTiming(TOTAL_MS, { duration: 250 }, done))
      : withTiming(TOTAL_MS, { duration: TOTAL_MS, easing: Easing.linear }, done);
    return () => cancelAnimation(clock);
  }, [ready, pageOpened, reduceMotion, clock]);

  const rise = useDerivedValue(() => 1 - Math.pow(1 - smooth(clock.value, RISE, TOTAL_MS), 1.6));
  /** The phoenix's place on the screen. Both clipped copies below follow it, so they meet at the icon's edge. */
  const bird = useDerivedValue(() => {
    const t = clock.value;
    const duck = smooth(t, DUCK, BURST);
    const small = PERCHED_SIZE + (TUCKED_SIZE - PERCHED_SIZE) * duck;
    const inside = iconY + PERCH_Y + (TUCKED_Y - PERCH_Y) * duck;
    const over = iconTop - 8 - TAIL * small;
    // One wide arc from the icon to the top of the screen, always speeding up, so there is no corner in it.
    const flown =
      t < CLEAR
        ? curve(t, BURST, CLEAR, inside, over, 0, -0.0007 * height)
        : curve(t, CLEAR, GONE, over, -0.56 * fullSize, -0.0007 * height, -0.0027 * height);
    // Eased as a ratio, which is how something flying at you appears to grow. Still growing as it passes overhead.
    const growth =
      t < CLOSE
        ? curve(t, FAR.from - 20, CLOSE, Math.log(small / fullSize), -0.16, 0.001, 0.0013)
        : curve(t, CLOSE, GONE, -0.16, 0.26, 0.0013, 0.0004);
    const scale = Math.exp(growth);
    // The app never overtakes it.
    const y = t < RISE ? flown : Math.min(flown, height * (1 - rise.value) - 12 - TAIL * fullSize * scale);
    const wings = 1 - 0.28 * (smooth(t, DUCK, BURST) - smooth(t, 270, FAR.from + 20));
    return { x: PERCH_X * (1 - duck), y, scale, wings };
  });
  // Inside the icon, seen only through it.
  const birdInside = useAnimatedStyle(() => ({
    opacity: reduceMotion || clock.value > CLEAR ? 0 : interpolate(clock.value, [DUCK - 70, DUCK - 20], [0, 1], "clamp"),
    transform: [
      { translateX: bird.value.x },
      { translateY: bird.value.y - iconY },
      { scaleX: bird.value.scale * bird.value.wings },
      { scaleY: bird.value.scale * (1 + (1 - bird.value.wings) * 0.3) },
    ],
  }));
  // Past the icon's top edge, free of it.
  const birdOutside = useAnimatedStyle(() => ({
    // Barely there rather than hidden, so the sheets are ready to draw when it bursts out.
    opacity: reduceMotion ? 0 : clock.value < BURST - 20 ? 0.01 : 1,
    transform: [
      { translateX: bird.value.x },
      { translateY: bird.value.y },
      { scaleX: bird.value.scale * bird.value.wings },
      { scaleY: bird.value.scale * (1 + (1 - bird.value.wings) * 0.3) },
    ],
  }));
  const flat = useAnimatedStyle(() => ({ opacity: clock.value < FAR.from ? 1 : 0 }));
  // Ends at the icon's edge until the phoenix is out, then opens up so it can fly in front.
  const sky = useAnimatedStyle(() => ({ height: clock.value < CLEAR ? iconTop + 1 : height }));
  const fullIcon = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 1 : interpolate(clock.value, [DUCK - 20, DUCK], [1, 0], "clamp"),
  }));
  const icon = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: 1, transform: [{ translateY: height / 2 - iconY }, { scale: 1 }] };
    const arrive = overshoot(interpolate(clock.value, [0, ICON_IN], [0, 1], "clamp"));
    const away = smooth(clock.value, 400, 600);
    return {
      opacity: 1 - away,
      transform: [{ translateY: ICON_SIZE * 2.4 * (1 - arrive) }, { scale: 1 - 0.45 * away }],
    };
  });
  const light = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0 : interpolate(clock.value, [DUCK, BURST, 370, 540], [0, 1, 0.8, 0], "clamp"),
  }));
  const app = useAnimatedStyle(() => {
    if (reduceMotion) return { opacity: clock.value / TOTAL_MS, borderRadius: 0, transform: [{ translateY: 0 }] };
    return {
      opacity: 1,
      borderRadius: interpolate(rise.value, [0.92, 1], [CORNER, 0], "clamp"),
      transform: [{ translateY: height * (1 - rise.value) }],
    };
  });
  // A lit top edge, so the app reads as a page being pulled up. Gone once it lands.
  const edge = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0 : interpolate(rise.value, [0, 0.03, 0.8, 0.98], [0, 1, 1, 0], "clamp"),
    transform: [{ translateY: height * (1 - rise.value) }],
  }));

  const phoenixImage = (
    <>
      <Image source={GLOW} fadeDuration={0} style={{ position: "absolute", width: fullSize * 1.4, height: fullSize * 1.4, opacity: 0.55 }} />
      <Image source={PHOENIX} fadeDuration={0} style={{ width: fullSize, height: fullSize }} />
    </>
  );
  const birdBox = { position: "absolute", width: fullSize, height: fullSize } as const;

  function countLoaded() {
    setLoaded((count) => count + 1);
  }

  function skip() {
    if (!ready) return;
    clock.value = TOTAL_MS;
    setFinished(true);
  }

  return (
    <View style={{ flex: 1, backgroundColor: BACKGROUND, overflow: "hidden" }}>
      {finished ? null : (
        <Animated.View key="icon" style={[styles.icon, { position: "absolute", left: (width - ICON_SIZE) / 2, top: iconTop }, icon]}>
          <Animated.View style={[styles.light, light]}>
            <Image source={LIGHT} resizeMode="stretch" fadeDuration={0} style={{ width: ICON_SIZE * 2.4, height: ICON_SIZE * 1.6 }} />
          </Animated.View>
          <Image source={EMPTY_ICON} onLoad={countLoaded} fadeDuration={0} style={styles.icon} />
          <View style={[StyleSheet.absoluteFill, styles.opening]}>
            <Animated.View style={[styles.center, birdBox, { left: (ICON_SIZE - fullSize) / 2, top: (ICON_SIZE - fullSize) / 2 }, birdInside]}>
              {phoenixImage}
            </Animated.View>
          </View>
          <Animated.View style={[StyleSheet.absoluteFill, fullIcon]}>
            <Image source={ICON} fadeDuration={0} style={styles.icon} />
          </Animated.View>
        </Animated.View>
      )}
      <Animated.View key="app" style={[{ flex: 1, overflow: "hidden" }, app]}>{children}</Animated.View>
      {finished ? null : (
        <Pressable
          key="phoenix"
          accessibilityLabel="Innovation Academy"
          accessibilityHint="Skips the opening animation"
          onPress={skip}
          style={StyleSheet.absoluteFill}
        >
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, edge]} />
          <Animated.View pointerEvents="none" style={[{ overflow: "hidden" }, sky]}>
            <Animated.View style={[styles.center, birdBox, { left: (width - fullSize) / 2, top: -fullSize / 2 }, birdOutside]}>
              <Animated.View style={[styles.center, StyleSheet.absoluteFill, flat]}>{phoenixImage}</Animated.View>
              <FlightSheet sheet={FAR} shownFrom={FAR.from} shownTo={SHEETS_CHANGE} clock={clock} size={fullSize} onLoad={countLoaded} />
              <FlightSheet sheet={NEAR} shownFrom={SHEETS_CHANGE} shownTo={TOTAL_MS} clock={clock} size={fullSize} onLoad={countLoaded} />
            </Animated.View>
          </Animated.View>
        </Pressable>
      )}
    </View>
  );
}

/** Shows one frame of a sheet at a time by sliding it behind a window the size of a frame. */
function FlightSheet({
  sheet,
  shownFrom,
  shownTo,
  clock,
  size,
  onLoad,
}: {
  sheet: typeof FAR;
  shownFrom: number;
  shownTo: number;
  clock: SharedValue<number>;
  size: number;
  onLoad: () => void;
}) {
  const { from, to, frames } = sheet;
  const shown = useAnimatedStyle(() => ({ opacity: clock.value >= shownFrom && clock.value < shownTo ? 1 : 0.01 }));
  const frame = useAnimatedStyle(() => {
    const index = Math.round(interpolate(clock.value, [from, to], [0, frames - 1], "clamp"));
    return {
      transform: [
        { translateX: -(index % SHEET_COLUMNS) * size },
        { translateY: -Math.floor(index / SHEET_COLUMNS) * size },
      ],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { overflow: "hidden" }, shown]}>
      <Animated.Image
        source={sheet.source}
        onLoad={onLoad}
        resizeMode="stretch"
        fadeDuration={0}
        style={[{ width: size * SHEET_COLUMNS, height: (size * frames) / SHEET_COLUMNS }, frame]}
      />
    </Animated.View>
  );
}

/** Moves between two values, leaving and arriving at the given speeds (per millisecond). */
function curve(time: number, start: number, end: number, a: number, b: number, speedA: number, speedB: number) {
  "worklet";
  const span = end - start;
  const p = Math.min(1, Math.max(0, (time - start) / span));
  const p2 = p * p;
  const p3 = p2 * p;
  return (
    (2 * p3 - 3 * p2 + 1) * a +
    (p3 - 2 * p2 + p) * span * speedA +
    (3 * p2 - 2 * p3) * b +
    (p3 - p2) * span * speedB
  );
}

/** Eases from 0 to 1 between two moments. */
function smooth(time: number, from: number, to: number) {
  "worklet";
  const progress = Math.min(1, Math.max(0, (time - from) / (to - from)));
  return progress * progress * (3 - 2 * progress);
}

/** Runs from 0 to 1, going slightly past before it settles. */
function overshoot(progress: number) {
  "worklet";
  const back = progress - 1;
  return 1 + 2.1 * back * back * back + 1.1 * back * back;
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  icon: { width: ICON_SIZE, height: ICON_SIZE },
  edge: {
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderColor: "rgba(255,140,70,0.55)",
    borderRadius: CORNER,
    shadowColor: "#ff7a2e",
    shadowOpacity: 0.7,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
  },
  // Follows the icon's own rounded shape.
  opening: { overflow: "hidden", borderRadius: ICON_SIZE * 0.26, borderCurve: "continuous" },
  light: { position: "absolute", left: -ICON_SIZE * 0.7, top: -ICON_SIZE * 0.72 },
});
