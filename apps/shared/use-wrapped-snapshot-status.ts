'use client';

import { useEffect } from "react";
import type { UsePaginatedQueryReturnType } from "convex/react";
import type { api } from "../convex/src/_generated/api";
import { summarizeWrappedStatus } from "./wrapped-status";

export const WRAPPED_STATUS_PAGE_SIZE = 50;

export function useCompleteWrappedSnapshotStatus(
  schoolYear: number,
  { results, status, loadMore }: UsePaginatedQueryReturnType<typeof api.wrapped.snapshots.snapshotStatusPage>,
) {
  useEffect(() => {
    if (status === "CanLoadMore") loadMore(WRAPPED_STATUS_PAGE_SIZE);
  }, [status, loadMore]);
  return status === "Exhausted" ? summarizeWrappedStatus(schoolYear, results) : undefined;
}
