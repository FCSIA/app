import { expect, test } from 'vitest';
import { auditPageStep, MAX_AUDIT_SCANS } from './audit-pagination';

test('sparse scans have a per-click budget and never skip an empty target', () => {
  const next = { current: true, loaded: 20, targetPage: 1, pageSize: 20, status: 'CanLoadMore' as const, scans: 0 };
  expect(auditPageStep(next)).toBe('scan');
  expect(auditPageStep({ ...next, status: 'LoadingMore' })).toBe('wait');
  expect(auditPageStep({ ...next, scans: MAX_AUDIT_SCANS })).toBe('stop');
  expect(auditPageStep({ ...next, scans: MAX_AUDIT_SCANS, loaded: 21 })).toBe('advance');
  expect(auditPageStep({ ...next, status: 'Exhausted' })).toBe('stop');
  expect(auditPageStep({ ...next, status: 'Exhausted', loaded: 22 })).toBe('advance');
  expect(auditPageStep({ ...next, current: false, loaded: 40 })).toBe('stop');
  expect(auditPageStep({ ...next, targetPage: 0, loaded: 0 })).toBe('scan');
});
