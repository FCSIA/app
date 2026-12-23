import { expect, test } from "vitest";
import { channelAudienceLabel } from "./channel-audience";

const units = [{ _id: "u1", name: "Build" }];
const roles = [{ _id: "r1", name: "Treasurer" }, { _id: "r2", name: "Captain" }];
const label = (channel: object) =>
  channelAudienceLabel({ visibility: "PRIVATE", accessPolicyVersion: 2, memberships: [], ...channel }, units, roles);

test("says who can open a channel", () => {
  expect(label({})).toBe("Everyone in the club");
  expect(label({ memberships: [{}] })).toBe("1 selected person");
  expect(label({ accessRoleIds: ["r1"] })).toBe("Treasurer");
  expect(label({ accessRoleIds: ["r1", "r2"], accessUnitId: "u1", memberships: [{}, {}] })).toBe("2 roles + Build branch or 2 selected");
});

test("describes channels made before role access", () => {
  expect(label({ accessPolicyVersion: undefined })).toBe("Selected people");
  expect(label({ accessPolicyVersion: undefined, visibility: "PUBLIC" })).toBe("Everyone in the club");
  expect(label({ accessPolicyVersion: undefined, audienceKind: "UNIT_LEADERS", audienceUnitId: "u1" })).toBe("Build branch");
});
