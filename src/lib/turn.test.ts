// @vitest-environment node
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { TURN_TTL_SECONDS, iceServersFor } from "./turn";

describe("ICE servers", () => {
  it("with no TURN settings returns STUN only and says there is no relay", () => {
    const r = iceServersFor("u1", 0, {} as never);
    expect(r.relay).toBe(false);
    expect(r.expiresAt).toBeNull();
    expect(r.iceServers).toHaveLength(1);
    expect(JSON.stringify(r)).not.toMatch(/credential/);
  });
  it("with TURN settings adds a relay whose username expires in an hour and whose password is the HMAC coturn expects", () => {
    const env = { TURN_URLS: "turn:turn.example.test:3478?transport=udp, turns:turn.example.test:5349", TURN_SECRET: "s3cret", STUN_URLS: "stun:turn.example.test:3478" } as never;
    const now = 1_700_000_000_000;
    const r = iceServersFor("user-7", now, env);
    expect(r.relay).toBe(true);
    expect(r.expiresAt).toBe(1_700_000_000 + TURN_TTL_SECONDS);
    const turn = r.iceServers[1];
    expect(turn.urls).toEqual(["turn:turn.example.test:3478?transport=udp", "turns:turn.example.test:5349"]);
    expect(turn.username).toBe(`${r.expiresAt}:user-7`);
    expect(turn.credential).toBe(createHmac("sha1", "s3cret").update(turn.username!).digest("base64"));
    expect(JSON.stringify(r)).not.toContain("s3cret");
    expect(r.iceServers[0].urls).toEqual(["stun:turn.example.test:3478"]);
  });
  it("two users get different passwords, and a changed secret changes them", () => {
    const env = { TURN_URLS: "turn:t:3478", TURN_SECRET: "a" } as never;
    const a = iceServersFor("u1", 1000, env).iceServers[1].credential;
    expect(iceServersFor("u2", 1000, env).iceServers[1].credential).not.toBe(a);
    expect(iceServersFor("u1", 1000, { TURN_URLS: "turn:t:3478", TURN_SECRET: "b" } as never).iceServers[1].credential).not.toBe(a);
  });
});
