'use client';

import { Fragment, useEffect, useState } from 'react';
import { CircleHelp, ListFilter, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTableCount, DataTableMobileMore, DataTableSection } from '@/components/data/data-table-section';
import {
  DataTableViewOptions,
} from '@/components/ui/data-table';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { useAdminAudit } from '../../_hooks/use-admin-audit';
import { AuditColumnFilter, type AuditFilterColumn } from './audit-filters';
import { AuditFilterBar } from './audit-filter-bar';
import { AuditSearch } from './audit-search';
import { AuditPagination, AuditTable, useAuditDataTable } from './audit-table';

const columns: AuditFilterColumn[] = ['When', 'Actor', 'Action', 'Record'];

/** Loaded rows include pages beyond the rows visible on this table page. */
function auditCountLabel(audit: ReturnType<typeof useAdminAudit>) {
  if (audit.isAuditLoading) return '—';
  const shown = audit.auditEvents.length;
  const total = audit.auditCounts?.exact ? audit.auditCounts.total : null;
  const unit = (n: number) =>
    audit.hasActiveAuditFilters
      ? n === 1
        ? 'match'
        : 'matches'
      : n === 1
        ? 'event'
        : 'events';
  if (total != null)
    return `${total.toLocaleString()} ${unit(total)}`;
  return audit.auditStatus === 'Exhausted'
    ? `${shown.toLocaleString()} ${unit(shown)}`
    : `${shown.toLocaleString()} ${unit(shown)} loaded`;
}

const SEARCH_HELP = [
  ['person:', 'Who did it'],
  ['action:', 'What they did'],
  ['type: record:', 'What it was done to'],
  ['text:', 'Words in the details'],
  ['source:system', 'Done by the app, or source:person'],
  ['after:2026-10-01', 'From this day on, in UTC'],
  ['before:2026-10-02', 'Up to and including this day'],
  ['"two words"', 'An exact phrase'],
  ['-word', 'Leaves a word out'],
] as const;

export function AuditSection() {
  const audit = useAdminAudit();
  const table = useAuditDataTable(audit);
  const total = audit.auditCounts?.total;
  const liveCount = auditCountLabel(audit);
  // A refresh keeps the previous rows on screen, so it keeps their count too.
  const [settledCount, setSettledCount] = useState(liveCount);
  useEffect(() => {
    if (!audit.isStale) setSettledCount(liveCount);
  }, [audit.isStale, liveCount]);
  const count = audit.isStale ? settledCount : liveCount;
  return (
    <>
      <DataTableSection
        label="Audit activity"
        toolbar={
          <>
          <div className="flex items-center gap-2">
            <AuditSearch audit={audit} table={table} />
            <DataTableViewOptions table={table} className="ml-auto hidden md:inline-flex" />
            <div className="hidden md:block"><Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Search syntax help"
                >
                  <CircleHelp />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 text-sm">
                <p className="font-medium">Search activity</p>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-muted-foreground">
                  {SEARCH_HELP.map(([term, meaning]) => (
                    <Fragment key={term}>
                      <dt className="font-mono text-xs leading-5 text-foreground">{term}</dt>
                      <dd>{meaning}</dd>
                    </Fragment>
                  ))}
                </dl>
              </PopoverContent>
            </Popover></div>
            <div className="md:hidden">
              <Drawer>
                <DrawerTrigger asChild>
                  <Button
                    type="button"
                    variant="tertiary"
                    size="icon"
                    aria-label={`Filters${audit.auditFilterChips.length ? ` (${audit.auditFilterChips.length})` : ''}`}
                  >
                    <ListFilter />
                  </Button>
                </DrawerTrigger>
                <DrawerContent>
                  <DrawerHeader>
                    <DrawerTitle>Filter activity</DrawerTitle>
                    <DrawerDescription>
                      Changes apply as you select filters.
                    </DrawerDescription>
                  </DrawerHeader>
                  <div className="min-h-0 space-y-6 overflow-y-auto px-4 pb-4">
                    {columns.map((column) => (
                      <section key={column} className="space-y-2">
                        <h3 className="font-semibold">{column}</h3>
                        <AuditColumnFilter
                          column={column}
                          surface="panel"
                          audit={audit}
                        />
                      </section>
                    ))}
                  </div>
                  <DrawerFooter>
                    <DrawerClose asChild>
                      <Button type="button">
                        Show{' '}
                        {audit.auditCounts?.exact && total != null
                          ? `${total.toLocaleString()} `
                          : ''}
                        {total === 1 ? 'event' : 'events'}
                      </Button>
                    </DrawerClose>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={audit.clearAuditFilters}
                    >
                      Clear filters
                    </Button>
                  </DrawerFooter>
                </DrawerContent>
              </Drawer>
            </div>
            <DataTableMobileMore table={table} help={<Popover>
              <PopoverTrigger asChild><Button variant="ghost" leadingIcon={CircleHelp}>Search help</Button></PopoverTrigger>
              <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] text-sm">
                <p className="font-medium">Search activity</p>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-muted-foreground">
                  {SEARCH_HELP.map(([term, meaning]) => <Fragment key={term}><dt className="font-mono text-xs leading-5 text-foreground">{term}</dt><dd>{meaning}</dd></Fragment>)}
                </dl>
              </PopoverContent>
            </Popover>} />
            <span className="hidden md:inline"><DataTableCount>{count}</DataTableCount></span>
          </div>
          {audit.advancedError ? (
            <p
              id="audit-query-error"
              role="status"
              className="text-xs text-destructive"
            >
              {audit.advancedError} Showing the last valid search.
            </p>
          ) : null}
          <div className="hidden md:block">
            <AuditFilterBar audit={audit} />
          </div>
          {audit.auditFilterChips.length ? (
            <div
              className="flex flex-wrap items-center gap-1 md:hidden"
              aria-label="Active filters"
            >
              {audit.auditFilterChips.map((chip) => (
                <Button
                  key={`${chip.field}:${chip.label}`}
                  type="button"
                  size="sm"
                  variant="secondary"
                  trailingIcon={X}
                  onClick={chip.clear}
                  aria-label={`Remove ${chip.field} filter: ${chip.label}`}
                >
                  <span className="mr-1 text-muted-foreground">{chip.field}</span>
                  <span>{chip.label}</span>
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={audit.clearAuditFilters}
              >
                Clear all
              </Button>
            </div>
          ) : null}
          </>
        }
        tableViewport="always"
        footer={<AuditPagination audit={audit} table={table} />}
      >
        <AuditTable audit={audit} table={table} />
      </DataTableSection>
    </>
  );
}
