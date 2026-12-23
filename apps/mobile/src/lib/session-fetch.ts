const TOKEN_PATH = "/convex/token";
const RETRY_MS = [1_000, 2_000, 4_000, 8_000];

type Fetch = typeof fetch;

/**
 * A failed token request reads as "signed out", so losing the connection would
 * drop someone on the sign-in page and leave them there once it came back. This
 * keeps asking until the server gives a real answer.
 */
export function createSessionFetch({
  request,
  hasSession,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: {
  request: Fetch;
  hasSession: () => boolean;
  wait?: (ms: number) => Promise<unknown>;
}): Fetch {
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes(TOKEN_PATH)) return request(input, init);

    for (let attempt = 0; ; attempt += 1) {
      let failure: unknown;
      try {
        const response = await request(input, init);
        if (response.status < 500 || !hasSession()) return response;
      } catch (error) {
        failure = error;
      }
      if (failure !== undefined && (!hasSession() || init?.signal?.aborted)) throw failure;
      await wait(RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)]!);
    }
  };
}
