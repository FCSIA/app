'use client';

import { COURSE_TERM_LABELS, PATHWAY_LABELS } from '~/apps/shared/labels';
import { cn } from '@/lib/utils';
import type { CourseSummary } from './types';

export function formatCourseNumbers(course: Pick<CourseSummary, 'courseNumbers'>) {
  return course.courseNumbers.filter(Boolean).join(' · ');
}

/** One quiet line of facts under a course name. */
export function CourseMeta({
  course,
  className,
}: {
  course: CourseSummary;
  className?: string;
}) {
  const facts = [
    course.department,
    course.pathway ? PATHWAY_LABELS[course.pathway] : null,
    course.gradeText ? `Grade ${course.gradeText.replace('-', '–')}` : null,
    course.term ? COURSE_TERM_LABELS[course.term] : null,
    formatCourseNumbers(course),
  ].filter(Boolean);

  return <span className={cn('block text-xs text-muted-foreground', className)}>{[...new Set(facts)].join(' · ')}</span>;
}
