import {
  ADMIN_MODERATION_HREF,
  REPORT_HREF,
  clubChannelHref,
  clubHref,
  clubJoinHref,
  clubVolunteeringHref,
  matchClubChannelPath,
  matchClubPath,
  matchClubPeoplePath,
  parseClubChannelLink,
  parseClubJoinLink,
} from "~/apps/shared/routes";

export function normalizeHref(href?: string | null) {
  if (!href) return "/";
  try {
    const url = new URL(href);
    return url.pathname + url.search;
  } catch {
    return href.startsWith("/") ? href : `/${href}`;
  }
}

export function resolveAppHref(href?: string | null) {
  const path = normalizeHref(href);

  if (path.startsWith("/announcements/")) return path;
  if (path.startsWith("/announcements")) return "/announcements";

  const channel = matchClubChannelPath(path);
  if (channel) {
    const link = parseClubChannelLink(new URLSearchParams(path.split("?", 2)[1]));
    const href = clubChannelHref(channel.clubId, channel.channelId);
    if (!link.whiteboardRequested) return href;
    return link.whiteboardId ? `${href}/whiteboards/${link.whiteboardId}` : `${href}/whiteboards`;
  }

  const clubPeople = matchClubPeoplePath(path);
  if (clubPeople) return `${clubHref(clubPeople.clubId)}/people`;

  const club = matchClubPath(path);
  if (club) {
    const volunteering = clubVolunteeringHref(club.clubId);
    if (path.startsWith(volunteering)) return volunteering;
    const join = parseClubJoinLink(new URLSearchParams(path.split("?", 2)[1]));
    if (join.code) return clubJoinHref(club.clubId, { code: join.code });
    if (join.unitId && join.unitCode) {
      return clubJoinHref(club.clubId, { unitId: join.unitId, unitCode: join.unitCode });
    }
    return clubHref(club.clubId);
  }

  if (path.startsWith("/courses/")) return path;
  if (path.startsWith("/courses")) return "/courses";
  if (path.startsWith("/calendar")) return "/calendar";
  if (path.startsWith("/schedule/friends/join/")) return path;
  if (path.startsWith("/schedule")) {
    const tab = new URLSearchParams(path.split("?", 2)[1]).get("tab");
    return `/calendar?view=${tab === "friends" ? "friends" : "schedule"}`;
  }
  if (path.startsWith("/events/")) return path;
  if (path.startsWith("/events")) return "/events";
  if (path.startsWith("/flex-friday/pass")) return "/flex-friday/pass";
  if (/^\/flex-friday\/[^/?]+\/workshop\/[^/?]+/.test(path)) return path;
  if (path.startsWith("/flex-friday")) return "/flex-friday";
  if (path.startsWith("/wrapped")) return "/wrapped";
  if (path.startsWith("/route-finder")) return path;
  if (path.startsWith(REPORT_HREF)) return "/feedback";
  if (path.startsWith("/notifications")) return "/notifications";
  if (path.startsWith("/profile")) return "/profile";
  if (path.startsWith("/settings/theme")) return "/settings/theme";
  const [pathname, search] = path.split("?", 2);
  if (pathname === ADMIN_MODERATION_HREF) return ADMIN_MODERATION_HREF;
  if (pathname === "/admin") {
    const tab = new URLSearchParams(search).get("tab");
    return tab === "moderation" || tab === "reports" ? ADMIN_MODERATION_HREF : "/admin";
  }
  if (/^\/admin\/feedback(\/[^/]+)?$/.test(pathname)) return pathname;
  if (pathname === "/admin/audit" || pathname === "/admin/users") return path;
  if (pathname === "/admin/analytics") return pathname;
  if (pathname.startsWith("/admin/")) return "/admin";

  return "/dashboard";
}
