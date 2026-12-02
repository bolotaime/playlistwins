import { describe, expect, it } from "vitest";
import {
  decryptPayload,
  encryptPayload,
  generatePkceChallenge,
  generateRandomToken,
} from "../crypto";

describe("AES-256-GCM session crypto", () => {
  const secret = "a-very-strong-test-secret-with-more-than-32-bytes";

  it("round-trips structured session payloads", () => {
    const payload = {
      spotify: {
        accessToken: "sp_access_123",
        expiresAt: 1800000000000,
        user: { id: "u1", displayName: "João" },
      },
    };

    const encrypted = encryptPayload(payload, secret);
    expect(encrypted).not.toContain("sp_access_123");

    const decrypted = decryptPayload<typeof payload>(encrypted, secret);
    expect(decrypted).toEqual(payload);
  });

  it("rejects tampered tokens or wrong secrets", () => {
    const encrypted = encryptPayload({ ok: true }, secret);
    expect(decryptPayload(encrypted, "different-secret-key-for-testing")).toBeNull();
    expect(decryptPayload(`${encrypted}tampered`, secret)).toBeNull();
  });

  it("generates deterministic PKCE S256 challenge", () => {
    const verifier = generateRandomToken(32);
    const challenge1 = generatePkceChallenge(verifier);
    const challenge2 = generatePkceChallenge(verifier);
    expect(challenge1).toBe(challenge2);
    expect(challenge1.length).toBeGreaterThan(30);
  });
});
