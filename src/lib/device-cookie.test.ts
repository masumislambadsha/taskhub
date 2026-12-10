import { describe, expect, it } from "vitest";
import {
  cleanDeviceId,
  DEVICE_COOKIE,
  deviceIdFromHeaders,
  newDeviceCookie,
  readDeviceCookie,
  verifyDeviceCookieValue,
} from "./device-cookie";

const H = (init: Record<string, string>) => new Headers(init);

describe("device cookie: issue and read", () => {
  it("issues a random UUID each time, signed so the server can verify it", () => {
    const a = newDeviceCookie()!;
    const b = newDeviceCookie()!;
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.id).not.toBe(b.id);
    expect(a.value.startsWith(`${a.id}.`)).toBe(true);
    expect(verifyDeviceCookieValue(a.value)).toBe(a.id);
  });

  it("rejects a forged, unsigned, truncated or re-signed value", () => {
    const { id, value } = newDeviceCookie()!;
    expect(verifyDeviceCookieValue(id)).toBeNull();
    expect(verifyDeviceCookieValue(`${id}.`)).toBeNull();
    expect(verifyDeviceCookieValue(`${id}.${"A".repeat(22)}`)).toBeNull();
    expect(verifyDeviceCookieValue(`${newDeviceCookie()!.id}.${value.split(".")[1]}`)).toBeNull();
    expect(verifyDeviceCookieValue(null)).toBeNull();
    expect(verifyDeviceCookieValue("")).toBeNull();
  });

  it("finds the cookie among others in the Cookie header", () => {
    const { id, value } = newDeviceCookie()!;
    expect(readDeviceCookie(`a=1; ${DEVICE_COOKIE}=${value}; b=2`)).toBe(id);
    expect(readDeviceCookie(`x_${DEVICE_COOKIE}=${value}`)).toBeNull();
    expect(readDeviceCookie(null)).toBeNull();
  });

  it("only accepts IDs that are safe to store", () => {
    expect(cleanDeviceId(" abcd1234-ef ")).toBe("abcd1234-ef");
    for (const bad of ["none", "short", "<script>alert(1)</script>", "a".repeat(65), "", null, undefined]) expect(cleanDeviceId(bad)).toBeNull();
  });
});

describe("device cookie: precedence over the x-device-id header", () => {
  it("prefers a valid cookie to the header, so a client cannot rotate its ID by changing the header", () => {
    const { id, value } = newDeviceCookie()!;
    for (const header of ["rotated-device-0001", "rotated-device-0002", "another-0000000003"]) {
      expect(deviceIdFromHeaders(H({ cookie: `${DEVICE_COOKIE}=${value}`, "x-device-id": header }))).toBe(id);
    }
  });

  it("uses the header when there is no cookie (mobile and API clients)", () => {
    expect(deviceIdFromHeaders(H({ "x-device-id": "mobile-device-12345" }))).toBe("mobile-device-12345");
  });

  it("uses the header when the cookie is forged or malformed, so a made-up cookie gains nothing", () => {
    expect(deviceIdFromHeaders(H({ cookie: `${DEVICE_COOKIE}=forged-id-123456.bad`, "x-device-id": "mobile-device-12345" }))).toBe("mobile-device-12345");
    expect(deviceIdFromHeaders(H({ cookie: `${DEVICE_COOKIE}=forged-id-123456.bad` }))).toBeNull();
  });

  it("ignores the old th_did cookie, which scripts could write", () => {
    expect(deviceIdFromHeaders(H({ cookie: "th_did=11112222-3333-4444" }))).toBeNull();
  });

  it("is null when nothing usable was sent", () => {
    expect(deviceIdFromHeaders(H({}))).toBeNull();
    expect(deviceIdFromHeaders(H({ "x-device-id": "none" }))).toBeNull();
  });
});
