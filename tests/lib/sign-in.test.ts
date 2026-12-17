import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/safe-next";
import { tooCommon } from "@/lib/validation/password";

describe("where to go after sign-in", () => {
  it("keeps paths on this site", () => {
    expect(safeNext("/dashboard/abc?x=1#y")).toBe("/dashboard/abc?x=1#y");
    expect(safeNext("/invite/Ab_-1")).toBe("/invite/Ab_-1");
  });
  it.each([null, "", "evil.com", "https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "/\n\\evil.com", "/./\\evil.com", "/x/..//evil.com", "javascript:alert(1)"])("refuses %j", (next) => {
    expect(safeNext(next)).toBe("/dashboard");
  });
});

describe("guessable passwords", () => {
  it("refuses the usual ones and the email itself", () => {
    for (const p of ["Password123", "12345678", "zzzzzzzzzz", "asha@example.test"]) expect(tooCommon(p, "asha@example.test")).toBe(true);
    expect(tooCommon("mango lassi tuesday", "asha@example.test")).toBe(false);
  });
});
