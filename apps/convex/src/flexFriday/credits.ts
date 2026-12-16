import { v } from "convex/values";
import { query } from "../_generated/server";
import { getMaybeCurrentAppUser } from "../../lib/currentUser";
import {
  FLEX_CREDITS_REQUIRED_PER_SEMESTER,
  FLEX_CREDITS_REQUIRED_PER_YEAR,
  flexAttendancesInRange,
  semesterRanges,
} from "./_credits";
import {
  schoolYearLabel,
  schoolYearRange,
  schoolYearStart,
} from "../../../shared/school-time";

export const getMyCredits = query({
  args: { schoolYearStart: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const user = await getMaybeCurrentAppUser(ctx);
    if (!user) return null;
    const start = args.schoolYearStart ?? schoolYearStart(new Date());
    const { start: rangeStart, end: rangeEnd } = schoolYearRange(start);

    const inRange = await flexAttendancesInRange(ctx, user._id, { start: rangeStart, end: rangeEnd });
    const scoped = await Promise.all(
      inRange.map(async ({ attendance: { fridayDate: _indexDate, ...attendance }, friday }) => {
        const workshop = await ctx.db.get(attendance.workshopId);
        return {
          ...attendance,
          workshop: workshop
            ? { _id: workshop._id, title: workshop.title }
            : null,
          flexFriday: {
            _id: friday._id,
            date: friday.date,
            type: friday.type,
          },
        };
      }),
    );
    const presentAttendances = scoped.filter((a) => a.status === "PRESENT");
    const earned = presentAttendances.length;

    const semesters = semesterRanges(start).map((sem) => {
      const semEarned = presentAttendances.filter(
        (a) => a.flexFriday.date >= sem.start && a.flexFriday.date <= sem.end,
      ).length;
      return {
        key: sem.key,
        label: sem.label,
        required: FLEX_CREDITS_REQUIRED_PER_SEMESTER,
        earned: semEarned,
        remaining: Math.max(FLEX_CREDITS_REQUIRED_PER_SEMESTER - semEarned, 0),
      };
    });

    return {
      studentId: user._id,
      schoolYearStart: start,
      schoolYearLabel: schoolYearLabel(start),
      required: FLEX_CREDITS_REQUIRED_PER_YEAR,
      earned,
      remaining: Math.max(FLEX_CREDITS_REQUIRED_PER_YEAR - earned, 0),
      semesters,
      attendances: scoped,
    };
  },
});
