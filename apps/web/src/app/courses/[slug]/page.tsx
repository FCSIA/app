'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@/lib/convex-react';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageFrame } from '@/components/layout/page-frame';
import { CourseMeta } from '@/components/courses/course-meta';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { api } from '~/apps/convex/src/_generated/api';

export default function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const course = useQuery(api.courses.catalog.get, { slug });

  // Only what the catalog has: a heading over "Not listed" tells nobody anything.
  const sections = course
    ? [
        { title: 'Overview', body: course.summary },
        { title: 'Prerequisites', body: course.prerequisitesText },
        { title: 'Topics', body: course.majorTopics },
        { title: 'Skills you’ll build', body: course.essentialSkills },
        { title: 'Student workload', body: course.studentWorkload },
        { title: 'Teacher workload', body: course.teacherWorkload },
      ].filter((section) => section.body)
    : [];

  return (
    <AppShell>
      <PageFrame>
        <div className="mx-auto w-full max-w-3xl space-y-6">
          <Button asChild variant="ghost" leadingIcon={ArrowLeft} className="-ml-3">
            <Link href="/courses">All courses</Link>
          </Button>

          {course ? (
            <>
              <header className="space-y-3">
                <h1 className="text-2xl font-bold text-foreground">{course.title}</h1>
                <CourseMeta course={course} />
              </header>
              {sections.map((section) => (
                <section key={section.title} className="space-y-1.5">
                  <h2 className="text-base font-semibold text-foreground">{section.title}</h2>
                  <p className="max-w-prose text-sm leading-6 text-foreground">{section.body}</p>
                </section>
              ))}
            </>
          ) : course === undefined ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            <Empty frame="dashed">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <BookOpen />
                </EmptyMedia>
                <EmptyTitle>This course isn’t in the catalog</EmptyTitle>
                <EmptyDescription>It may have been renamed. Search all courses to find it.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </PageFrame>
    </AppShell>
  );
}
