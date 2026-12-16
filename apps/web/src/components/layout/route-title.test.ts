import { describe, expect, test } from 'vitest';
import { routeDocumentTitle } from './route-title';
import { SCHEDULE_FRIENDS_HREF } from '~/apps/shared/routes';

describe('routeDocumentTitle', () => {
  test('maps top-level tabs and nested routes without including IA', () => {
    const cases: Array<[string, string | undefined, string]> = [
      ['/', undefined, 'Dashboard'],
      ['/events', undefined, 'Events'],
      ['/events/evt-123', undefined, 'Events'],
      ['/clubs', undefined, 'Clubs'],
      ['/clubs/club-1/channels/chan-1', undefined, 'Clubs'],
      ['/clubs/discover', undefined, 'Clubs'],
      ['/announcements', undefined, 'Announcements'],
      ['/schedule', undefined, 'Schedule'],
      ['/schedule', SCHEDULE_FRIENDS_HREF, 'Friends'],
      ['/schedule/friends/join/abc', undefined, 'Friends'],
      ['/schedule/groups/grp-1', undefined, 'Friends'],
      ['/calendar', undefined, 'Calendar'],
      ['/flex-friday', undefined, 'Flex Friday'],
      ['/route-finder', undefined, 'Route Finder'],
      ['/notifications', undefined, 'Notifications'],
      ['/report', undefined, 'Feedback'],
      ['/profile', undefined, 'Profile & Settings'],
      ['/admin/users', undefined, 'Users'],
      ['/admin/audit', undefined, 'Audit log'],
      ['/admin/moderation', undefined, 'Reports'],
      ['/admin', undefined, 'Admin'],
      ['/login', undefined, 'Sign in'],
      ['/wrapped', undefined, 'Wrapped'],
    ];

    for (const [pathname, activeHref, expected] of cases) {
      const title = routeDocumentTitle(pathname, activeHref);
      expect(title).toBe(expected);
      expect(title).not.toMatch(/\bIA\b/i);
    }
  });
});
