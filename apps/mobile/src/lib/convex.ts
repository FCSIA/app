import { ConvexReactClient } from "convex/react";
import { convexUrl } from "./env";
import { localBackendOrigin, withReachableFileLinks } from "./local-files";

/** Corrects file links from a local backend as they arrive, so every screen gets usable ones. */
class LocalBackendSocket extends WebSocket {
  get onmessage() {
    return super.onmessage;
  }

  set onmessage(listener: WebSocket["onmessage"]) {
    super.onmessage = listener
      ? (event) =>
          listener.call(
            this,
            (typeof event.data === "string"
              ? { data: withReachableFileLinks(event.data) }
              : event) as Parameters<typeof listener>[0],
          )
      : null;
  }
}

export const convex = new ConvexReactClient(
  convexUrl,
  localBackendOrigin(convexUrl) ? { webSocketConstructor: LocalBackendSocket as typeof WebSocket } : {},
);
