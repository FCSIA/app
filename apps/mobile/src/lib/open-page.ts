import { router, type Href } from "expo-router";

const TAB_PATHS = new Set(["/dashboard", "/calendar", "/clubs", "/notifications", "/profile"]);

/** Opens any page. A tab is switched to, closing what is on top of it, rather than opened a second time. */
export function openPage(href: Href) {
  const path = (typeof href === "string" ? href : href.pathname).split("?")[0]!;
  if (!TAB_PATHS.has(path)) {
    router.push(href);
    return;
  }
  if (router.canDismiss()) router.dismissAll();
  router.navigate(href);
}

/** Goes back, or Home when a link or notification opened this page first. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/dashboard");
}
