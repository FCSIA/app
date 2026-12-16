// A server scan can consume its candidate or byte budget without one match.
// Let the user decide whether to continue after three additional cursor pages.
export const MAX_AUDIT_SCANS = 3;

export function auditPageStep({
  current, loaded, targetPage, pageSize, status, scans,
}: {
  current: boolean;
  loaded: number;
  targetPage: number;
  pageSize: number;
  status: 'CanLoadMore' | 'LoadingMore' | 'Exhausted' | 'LoadingFirstPage';
  scans: number;
}) {
  if (!current || status === 'LoadingFirstPage') return 'stop';
  const start = targetPage * pageSize;
  if (loaded >= start + pageSize) return 'advance';
  if (status === 'LoadingMore') return 'wait';
  if (status === 'Exhausted' || scans >= MAX_AUDIT_SCANS) {
    return loaded > start ? 'advance' : 'stop';
  }
  return 'scan';
}
