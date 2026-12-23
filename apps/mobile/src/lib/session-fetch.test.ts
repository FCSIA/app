import { describe, expect, it, vi } from "vitest";
import { createSessionFetch } from "./session-fetch";

const TOKEN = "https://school.test/api/auth/convex/token";
const reply = (status: number) => new Response("{}", { status });

function setup(answers: Array<Response | Error>, hasSession = () => true) {
  const request = vi.fn(async () => {
    const answer = answers.shift()!;
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const wait = vi.fn(async () => {});
  return { request, wait, fetch: createSessionFetch({ request: request as unknown as typeof fetch, hasSession, wait }) };
}

describe("session fetch", () => {
  it("keeps asking for a token until the server answers", async () => {
    const { fetch, request, wait } = setup([new TypeError("Network request failed"), reply(503), reply(200)]);
    expect((await fetch(TOKEN)).status).toBe(200);
    expect(request).toHaveBeenCalledTimes(3);
    expect(wait.mock.calls).toEqual([[1_000], [2_000]]);
  });

  it("believes the server when it says the session is over", async () => {
    const { fetch, request } = setup([reply(401)]);
    expect((await fetch(TOKEN)).status).toBe(401);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("stops once nobody is signed in", async () => {
    const { fetch, wait } = setup([new TypeError("Network request failed")], () => false);
    await expect(fetch(TOKEN)).rejects.toThrow("Network request failed");
    expect(wait).not.toHaveBeenCalled();
  });

  it("lets every other request fail straight away", async () => {
    const { fetch, request } = setup([new TypeError("Network request failed")]);
    await expect(fetch("https://school.test/api/auth/sign-in/username")).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
