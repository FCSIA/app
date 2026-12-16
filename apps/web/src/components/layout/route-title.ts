import { adminSectionLabel } from '@/lib/admin-sections';
import { APP_ROUTES, isUnderPath } from '@/lib/routes';
import { SCHEDULE_FRIENDS_HREF } from '~/apps/shared/routes';

const EXTRA_ROUTE_TITLES: ReadonlyArray<{ prefix: string; title: string }> = [
  { prefix: '/courses', title: 'Courses' },
  { prefix: '/change-password', title: 'Change password' },
  { prefix: '/device', title: 'Sign in to the command-line client' },
  { prefix: '/login', title: 'Sign in' },
  { prefix: '/logout', title: 'Sign out' },
];

/** Resolves the browser tab title for the current route without any app-name prefix. */
export function routeDocumentTitle(pathname: string, activeHref?: string): string {
  if (
    activeHref === SCHEDULE_FRIENDS_HREF ||
    isUnderPath(pathname, '/schedule/friends') ||
    isUnderPath(pathname, '/schedule/groups')
  ) {
    return 'Friends';
  }

  if (pathname === '/') return 'Dashboard';

  if (isUnderPath(pathname, '/admin')) {
    const [, , segment] = pathname.split('/');
    return adminSectionLabel(segment) ?? 'Admin';
  }

  const navMatch = APP_ROUTES.find(
    (route) => route.path !== '/' && 'label' in route && route.label && isUnderPath(pathname, route.path),
  );
  if (navMatch && 'label' in navMatch && navMatch.label) {
    return navMatch.label;
  }

  const extraMatch = EXTRA_ROUTE_TITLES.find(({ prefix }) => isUnderPath(pathname, prefix));
  if (extraMatch) return extraMatch.title;

  return 'Dashboard';
}
