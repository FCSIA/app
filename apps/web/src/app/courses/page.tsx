'use client';

import {
  GRADE_LEVELS,
  isPathway,
  type Pathway,
  PATHWAY_LABELS,
} from '~/apps/shared/labels';
import { useDeferredValue, useState } from 'react';
import Link from 'next/link';
import { usePaginatedQuery, useQuery } from '@/lib/convex-react';
import { BookOpen, ChevronRight } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { PageFrame } from '@/components/layout/page-frame';
import { CourseMeta } from '@/components/courses/course-meta';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { SearchInput } from '@/components/ui/search';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { useCurrentUser } from '@/lib/auth';
import { api } from '~/apps/convex/src/_generated/api';


export default function CoursesPage() {
  const user = useCurrentUser();
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('ALL');
  const [pathway, setPathway] = useState<Pathway | 'ALL'>('ALL');
  const [grade, setGrade] = useState('ALL');
  const deferredSearch = useDeferredValue(search);

  const parsedGrade = grade === 'ALL' ? undefined : Number.parseInt(grade, 10);
  const {
    results: courses,
    status: coursesStatus,
    loadMore: loadMoreCourses,
  } = usePaginatedQuery(
    api.courses.catalog.listPage,
    {
      q: deferredSearch.trim() || undefined,
      department: department === 'ALL' ? undefined : department,
      pathway: pathway === 'ALL' ? undefined : pathway,
      gradeLevel: parsedGrade,
    },
    { initialNumItems: 40 },
  );
  const isLoading = coursesStatus === 'LoadingFirstPage';
  const catalogMetadata = useQuery(api.courses.catalog.listDepartments, {});
  const departments = catalogMetadata?.departments ?? [];

  const hasFilters = Boolean(search) || department !== 'ALL' || pathway !== 'ALL' || grade !== 'ALL';

  function clearFilters() {
    setSearch('');
    setDepartment('ALL');
    setPathway('ALL');
    setGrade('ALL');
  }

  return (
    <AppShell>
      <PageFrame>
        <div className="mx-auto w-full max-w-3xl space-y-6">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-2xl font-bold text-foreground">Courses</h1>
            {user?.gradeLevel && grade !== String(user.gradeLevel) ? (
              <Button variant="tertiary" size="sm" onClick={() => setGrade(String(user.gradeLevel))}>
                Show grade {user.gradeLevel}
              </Button>
            ) : null}
          </div>

          <SearchInput
            value={search}
            onValueChange={setSearch}
            placeholder="Search by name or course number"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Select value={department} onValueChange={setDepartment}>
              <SelectTrigger placeholder="Department" />
              <SelectContent>
                <SelectItem index={0} value="ALL">All departments</SelectItem>
                {departments.map((entry) => (
                  <SelectItem index={0} key={entry} value={entry}>
                    {entry}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={pathway}
              onValueChange={(value) => setPathway(isPathway(value) ? value : 'ALL')}
            >
              <SelectTrigger placeholder="Pathway" />
              <SelectContent>
                <SelectItem index={0} value="ALL">All pathways</SelectItem>
                {(['ENGINEERING', 'INFORMATION_TECHNOLOGY', 'HEALTH_SCIENCE'] as const).map((value) => (
                  <SelectItem index={0} key={value} value={value}>{PATHWAY_LABELS[value]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={grade} onValueChange={setGrade}>
              <SelectTrigger placeholder="Grade" />
              <SelectContent>
                <SelectItem index={0} value="ALL">All grades</SelectItem>
                {GRADE_LEVELS.map((entry) => (
                  <SelectItem index={0} key={entry} value={String(entry)}>
                    Grade {entry}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : courses.length > 0 || coursesStatus !== 'Exhausted' ? (
            <>
              {courses.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing found yet. Load more to keep looking.</p>
              ) : (
                <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                  {courses.map((course) => (
                    <li key={course.id}>
                      <Link
                        href={`/courses/${course.slug}`}
                        className="flex items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-hover focus-visible:bg-hover"
                      >
                        <span className="min-w-0 flex-1 space-y-0.5">
                          <span className="block text-sm font-semibold text-foreground">{course.title}</span>
                          <CourseMeta course={course} />
                        </span>
                        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {coursesStatus !== 'Exhausted' ? (
                <div className="flex justify-center">
                  <Button
                    variant="tertiary"
                    onClick={() => loadMoreCourses(40)}
                    disabled={coursesStatus !== 'CanLoadMore'}
                  >
                    {coursesStatus === 'LoadingMore' ? 'Loading…' : 'Load more'}
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <Empty frame="dashed">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <BookOpen />
                </EmptyMedia>
                <EmptyTitle>No courses match</EmptyTitle>
                <EmptyDescription>Try a shorter search or fewer filters.</EmptyDescription>
              </EmptyHeader>
              {hasFilters ? (
                <Button variant="tertiary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : null}
            </Empty>
          )}
        </div>
      </PageFrame>
    </AppShell>
  );
}
