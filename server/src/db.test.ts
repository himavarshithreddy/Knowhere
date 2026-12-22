import { describe, it, expect, vi } from "vitest";
import mongoose from "mongoose";
import { connectDb } from "./db.js";
import { config } from "./config.js";

describe("connectDb", () => {
  it("calls mongoose.connect with config.mongoUri", async () => {
    const spy = vi.spyOn(mongoose, "connect").mockResolvedValueOnce(mongoose as any);
    await connectDb();
    expect(spy).toHaveBeenCalledWith(config.mongoUri);
    spy.mockRestore();
  });
});
