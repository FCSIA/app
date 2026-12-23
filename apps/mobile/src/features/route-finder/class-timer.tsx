import { View } from "react-native";
import { Card, Txt } from "@/components/ui";
import {
  countdownLabel,
  resolvedBlockTitle,
  schoolDayProgress,
  secondsUntil,
  walkTiming,
  type ScheduleDay,
} from "@/features/dashboard/schedule-day";
import { useClock } from "@/lib/clock";
import { useSecond } from "@/lib/use-minute";
import { spacing } from "@/lib/tokens";

/** Before the first class there is nothing to be late for until it is this close. */
const BEFORE_SCHOOL_SECONDS = 60 * 60;

/** The bell to beat: time left in class, or time left to reach the next one. */
export function ClassTimer({ day }: { day: ScheduleDay | undefined }) {
  const now = useSecond();
  if (!day) return null;
  const { current, next, passing } = schoolDayProgress(day, now);
  const target = current ? current.endTime : next?.startTime;
  if (!target) return null;
  const left = secondsUntil(target, now);
  if (!current && !passing && left > BEFORE_SCHOOL_SECONDS) return null;

  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt variant="caption" tone="muted">{current ? "Now" : "Get to class"}</Txt>
        <Txt variant="label" numberOfLines={1}>{resolvedBlockTitle((current ?? next)!)}</Txt>
        {current && next ? (
          <Txt variant="caption" tone="muted" numberOfLines={1}>Next: {resolvedBlockTitle(next)}</Txt>
        ) : null}
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Txt variant="section" style={{ fontVariant: ["tabular-nums"] }}>{countdownLabel(left)}</Txt>
        <Txt variant="caption" tone="muted">{current ? "left in class" : "to get there"}</Txt>
      </View>
    </Card>
  );
}

/** Whether this walk gets you to the next class before the bell. */
export function WalkTiming({ day, minutes }: { day: ScheduleDay | undefined; minutes: number }) {
  const now = useSecond();
  const { use24HourTime } = useClock();
  if (!day) return null;
  const { current, next } = schoolDayProgress(day, now);
  if (!next) return null;
  const left = secondsUntil(next.startTime, now);
  if (left > BEFORE_SCHOOL_SECONDS && !current) return null;
  const timing = walkTiming(minutes, next.startTime, now, use24HourTime);
  return (
    <Txt variant="caption" tone={timing.onTime ? "muted" : "destructive"}>
      {timing.text} for {resolvedBlockTitle(next)}
    </Txt>
  );
}
