'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Table } from '@tanstack/react-table';
import { Ellipsis } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTableViewOptions } from '@/components/ui/data-table';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/**
 * The admin data-table anatomy, taken from the audit log: a toolbar pinned to
 * the top of the page's scroll viewport, then the table (or list) on the main
 * surface with no card frame. Place it directly in an `AdminScrollPanel`;
 * the toolbar pulls up into that viewport's top padding so rows never show
 * above it. A footer fills short lists to the viewport height and stays
 * below the visible rows while a long list scrolls.
 */
export function DataTableSection({
  label,
  toolbar,
  footer,
  footerClassName,
  tableViewport,
  children,
  className,
}: {
  label: string;
  toolbar: ReactNode;
  footer?: ReactNode;
  footerClassName?: string;
  /** A Fluid fill table owns vertical scrolling, with phone cards optionally in flow. */
  tableViewport?: "always" | "desktop";
  children: ReactNode;
  className?: string;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    // Sticky offsets start below the viewport's top padding; the toolbar's
    // negative top pulls it into that padding, so the header sits that much
    // higher. Its height changes with chips, tabs, and errors.
    const observer = new ResizeObserver(() =>
      sectionRef.current?.style.setProperty(
        '--table-sticky-top',
        `${toolbar.offsetHeight + Number.parseFloat(getComputedStyle(toolbar).top)}px`,
      ),
    );
    observer.observe(toolbar);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label={label}
      className={cn(
        'flex min-w-0 flex-col [--data-table-substrate:var(--app-main-bg)] [--scroll-cue-color:rgb(0_0_0/0.16)] dark:[--scroll-cue-color:rgb(0_0_0/0.6)]',
        footer != null && 'min-h-[100cqh]',
        tableViewport === 'always' && 'h-[100cqh]',
        tableViewport === 'desktop' && 'md:h-[100cqh]',
        className,
      )}
    >
      <div
        ref={toolbarRef}
        data-slot="table-toolbar"
        className={cn(
          'sticky -top-3 z-30 -mt-3 flex shrink-0 flex-col gap-2 bg-(--app-main-bg) pb-3 pt-3',
          'after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-8 after:bg-linear-to-b after:from-(--scroll-cue-color) after:to-transparent after:opacity-0 motion-safe:after:transition-opacity',
          'group-data-[at-scroll-start=false]/admin-scroll:after:opacity-100',
        )}
      >
        {toolbar}
      </div>
      {children}
      {footer != null ? (
        <div
          data-slot="table-footer"
          className={cn(
            'sticky bottom-0 z-20 mt-auto shrink-0 bg-(--app-main-bg) py-2',
            'before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-8 before:bg-linear-to-t before:from-(--scroll-cue-color) before:to-transparent before:opacity-0 motion-safe:before:transition-opacity',
            'group-data-[at-scroll-end=false]/admin-scroll:before:opacity-100',
            footerClassName,
          )}
        >
          {footer}
        </div>
      ) : null}
    </section>
  );
}

/** The toolbar's live record count, e.g. "12 reports" or "40/120 users". */
export function DataTableCount({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 text-xs tabular-nums text-muted-foreground" role="status" aria-live="polite">
      {children}
    </span>
  );
}


/** Secondary phone toolbar controls share one disclosure. */
export function DataTableMobileMore<T>({ table, help }: { table: Table<T>; help: ReactNode }) {
  return <div className="md:hidden"><Popover>
    <PopoverTrigger asChild><Button variant="ghost" size="icon" aria-label="More table options"><Ellipsis /></Button></PopoverTrigger>
    <PopoverContent align="end" className="flex w-max min-w-44 flex-col items-start gap-1 p-1">
      <DataTableViewOptions table={table} labelled />
      {help}
    </PopoverContent>
  </Popover></div>;
}
