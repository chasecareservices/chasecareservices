import { describe, expect, it } from "vitest";
import { shouldRescue } from "./AuthLinkRescue";

describe("shouldRescue", () => {
  it("forwards a reset code that landed on the homepage", () => {
    expect(shouldRescue("/", "?code=abc", "")).toBe(true);
  });
  it("forwards sign-in tokens or link errors in the address", () => {
    expect(shouldRescue("/about", "", "#access_token=a&refresh_token=b&type=recovery")).toBe(true);
    expect(shouldRescue("/", "", "#error=access_denied&error_code=otp_expired")).toBe(true);
  });
  it("leaves ordinary pages alone, including certificate checks", () => {
    expect(shouldRescue("/", "", "")).toBe(false);
    expect(shouldRescue("/certificates/verify", "?code=CC-2026-0001", "")).toBe(false);
    expect(shouldRescue("/care-services", "", "#home")).toBe(false);
  });
});
