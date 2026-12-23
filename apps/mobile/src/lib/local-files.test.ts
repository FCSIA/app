import { describe, expect, test } from "vitest";
import { isLocalBackendFile, withReachableFileLinks } from "./local-files";

const mac = "http://my-mac.local:3210";
const hosted = "https://school.convex.cloud";

describe("files from a local backend", () => {
  test("points file links at the computer the phone can reach", () => {
    expect(withReachableFileLinks('{"a":"http://127.0.0.1:3210/api/storage/1","b":"http://localhost:3210/api/storage/2?t=x"}', mac))
      .toBe('{"a":"http://my-mac.local:3210/api/storage/1","b":"http://my-mac.local:3210/api/storage/2?t=x"}');
  });

  test("leaves other text and hosted backends alone", () => {
    expect(withReachableFileLinks("see http://127.0.0.1:3000/clubs", mac)).toBe("see http://127.0.0.1:3000/clubs");
    expect(withReachableFileLinks("http://127.0.0.1:3210/api/storage/1", hosted)).toBe("http://127.0.0.1:3210/api/storage/1");
  });

  test("trusts plain http only for files on the configured local backend", () => {
    expect(isLocalBackendFile(new URL(`${mac}/api/storage/1`), mac)).toBe(true);
    expect(isLocalBackendFile(new URL(`${mac}/other`), mac)).toBe(false);
    expect(isLocalBackendFile(new URL("http://files.example.edu/api/storage/1"), mac)).toBe(false);
    expect(isLocalBackendFile(new URL("http://school.convex.cloud/api/storage/1"), hosted)).toBe(false);
  });
});
