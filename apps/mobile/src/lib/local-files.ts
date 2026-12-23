/**
 * A local backend runs on a computer and calls itself 127.0.0.1 in every file link it hands out.
 * On a phone that address is the phone, so photos and uploads would fail. The app already knows the
 * computer's real address, so file links are pointed there instead. Hosted backends use https and
 * are left alone.
 */
const configuredBackend = process.env.EXPO_PUBLIC_CONVEX_URL;
const loopbackStorage = /http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/api\/storage\//g;

/** The backend's origin when it is a plain-http development server, otherwise null. */
export function localBackendOrigin(backendUrl = configuredBackend) {
  try {
    const url = new URL(backendUrl ?? "");
    return url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function withReachableFileLinks(message: string, backendUrl = configuredBackend) {
  const origin = localBackendOrigin(backendUrl);
  return origin ? message.replace(loopbackStorage, `${origin}/api/storage/`) : message;
}

/** Whether a link is a file served by the development backend this app was built for. */
export function isLocalBackendFile(url: URL, backendUrl = configuredBackend) {
  return url.origin === localBackendOrigin(backendUrl) && url.pathname.startsWith("/api/storage/");
}
