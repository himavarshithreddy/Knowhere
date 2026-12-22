import { describe, it, expect, vi } from "vitest";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { setAuthCookie, clearAuthCookie, requireAuth } from "./auth.js";

describe("auth middleware", () => {
  it("sets and clears the auth cookie", () => {
    const cookie = vi.fn();
    const clearCookie = vi.fn();
    const res = { cookie, clearCookie } as any;

    setAuthCookie(res, "user-123");
    expect(cookie).toHaveBeenCalledWith(
      "token",
      expect.any(String),
      expect.objectContaining({ httpOnly: true, sameSite: "lax" })
    );

    clearAuthCookie(res);
    expect(clearCookie).toHaveBeenCalledWith(
      "token",
      expect.objectContaining({ httpOnly: true, sameSite: "lax" })
    );
  });

  it("rejects missing token with 401", () => {
    const status = vi.fn().mockReturnThis();
    const json = vi.fn();
    const next = vi.fn();

    requireAuth({ cookies: {} } as any, { status, json } as any, next);
    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ error: "Sign in is required." });
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects invalid/expired token with 401", () => {
    const status = vi.fn().mockReturnThis();
    const json = vi.fn();
    const next = vi.fn();

    requireAuth({ cookies: { token: "bad.jwt.token" } } as any, { status, json } as any, next);
    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({ error: "Session expired. Sign in again." });
    expect(next).not.toHaveBeenCalled();
  });

  it("verifies valid token, populates req.auth, and calls next", () => {
    const token = jwt.sign({ uid: "u-42" }, config.jwtSecret, { expiresIn: "1h" });
    const req: any = { cookies: { token } };
    const next = vi.fn();

    requireAuth(req, {} as any, next);
    expect(req.auth).toMatchObject({ uid: "u-42" });
    expect(next).toHaveBeenCalledTimes(1);
  });
});
