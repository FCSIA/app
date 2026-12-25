import type {
  ScheduleLunchPeriod,
  StudentScheduleDraftEntry,
  StudentScheduleRecord,
} from '@/components/schedule/types';

export type ScheduleTab = 'my' | 'friends' | 'admin';

export type ScheduleDraftState = {
  source: StudentScheduleRecord | null | undefined;
  entries: StudentScheduleDraftEntry[];
  isPublic: boolean;
  lunchPeriod: ScheduleLunchPeriod | null;
};
