import { describe, expect, it } from "vitest";
import { readDuration, readJoinCode, readLink, readSchoolId } from "./forgiving-input";
import { clubJoinHref } from "./routes";

describe("readJoinCode", () => {
  it("ignores case, spaces and dashes", () => {
    expect(readJoinCode(" ab12-cd34 ef56 ")).toBe("AB12CD34EF56");
  });
  it("finds the code in a pasted join link", () => {
    expect(readJoinCode(`https://school.example${clubJoinHref("c1", { code: "AB12CD34EF56" })}`)).toBe("AB12CD34EF56");
    expect(readJoinCode(`https://school.example${clubJoinHref("c1", { unitId: "u1", unitCode: "XYZ789" })}`)).toBe("XYZ789");
  });
});

describe("readSchoolId", () => {
  it("drops spaces and capitalizes", () => {
    expect(readSchoolId(" stu 001 ")).toBe("STU001");
  });
});

describe("readLink", () => {
  it("adds or upgrades the start of an address", () => {
    expect(readLink("school.org/club?id=1")).toBe("https://school.org/club?id=1");
    expect(readLink("http://school.org")).toBe("https://school.org");
    expect(readLink(" HTTPS://school.org ")).toBe("https://school.org");
  });
  it("refuses what isn’t a web address", () => {
    for (const text of ["", "hello", "two words.com", "javascript:alert(1)", "ftp://school.org", "file:///etc"]) {
      expect(readLink(text)).toBeNull();
    }
  });
});

describe("readDuration", () => {
  it("reads hours as a number, a decimal or a clock time", () => {
    expect(readDuration("1", "30")).toBe(90);
    expect(readDuration("1.5", "")).toBe(90);
    expect(readDuration("1,5", "")).toBe(90);
    expect(readDuration("1:30", "")).toBe(90);
    expect(readDuration("", "90")).toBe(90);
  });
  it("refuses what isn’t a length of time", () => {
    for (const hours of ["1:75", "abc", "-1", "1.2.3", "."]) expect(readDuration(hours, "")).toBeNull();
  });
});
