import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

const { catFindMock, catFindOneMock, catCountMock, catCreateMock, resUpdateManyMock } = vi.hoisted(() => ({
  catFindMock: vi.fn(),
  catFindOneMock: vi.fn(),
  catCountMock: vi.fn(),
  catCreateMock: vi.fn(),
  resUpdateManyMock: vi.fn(),
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    req.auth = { uid: "u-cat" };
    next();
  },
}));
vi.mock("../models/index.js", () => ({
  Category: {
    find: catFindMock,
    findOne: catFindOneMock,
    countDocuments: catCountMock,
    create: catCreateMock,
  },
  Resource: { updateMany: resUpdateManyMock },
}));

import { categoriesRouter } from "./categories.js";

const mkCat = (over: any = {}) => ({
  categoryId: "c1",
  name: "Tech",
  normalizedName: "tech",
  order: 0,
  isDefault: false,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  save: vi.fn().mockResolvedValue(undefined),
  deleteOne: vi.fn().mockResolvedValue(undefined),
  ...over,
});

describe("categories route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const makeApp = () => {
    const app = express();
    app.use(express.json());
    app.use("/api/categories", categoriesRouter);
    return app;
  };

  it("GET / lists sorted categories", async () => {
    catFindMock.mockReturnValueOnce({ sort: vi.fn().mockResolvedValue([mkCat()]) });
    const res = await request(makeApp()).get("/api/categories");
    expect(res.status).toBe(200);
    expect(res.body[0].name).toBe("Tech");
  });

  it("POST / validates name, checks duplicate, and creates category", async () => {
    const app = makeApp();
    expect((await request(app).post("/api/categories").send({ name: "  " })).status).toBe(400);

    catFindOneMock.mockResolvedValueOnce(mkCat());
    expect((await request(app).post("/api/categories").send({ name: "Tech" })).status).toBe(409);

    catFindOneMock.mockResolvedValueOnce(null);
    catCountMock.mockResolvedValueOnce(2);
    catCreateMock.mockImplementationOnce(async (doc: any) => mkCat(doc));
    const created = await request(app).post("/api/categories").send({ name: "DSA" });
    expect(created.status).toBe(201);
    expect(created.body.name).toBe("DSA");
  });

  it("PATCH /reorder validates array and updates order", async () => {
    const app = makeApp();
    expect((await request(app).patch("/api/categories/reorder").send({ order: "bad" })).status).toBe(400);

    const c1 = mkCat({ categoryId: "c1", order: 0 });
    const c2 = mkCat({ categoryId: "c2", order: 1 });
    catFindMock
      .mockResolvedValueOnce([c1, c2])
      .mockReturnValueOnce({ sort: vi.fn().mockResolvedValue([c2, c1]) });

    const res = await request(app).patch("/api/categories/reorder").send({ order: ["c2", "c1", "missing"] });
    expect(res.status).toBe(200);
    expect(c2.order).toBe(0);
    expect(c1.order).toBe(1);
    expect(c1.save).toHaveBeenCalled();
  });

  it("PATCH /:id handles 404, default category guard, empty/dup name, and updates", async () => {
    const app = makeApp();
    catFindOneMock.mockResolvedValueOnce(null);
    expect((await request(app).patch("/api/categories/x").send({ name: "A" })).status).toBe(404);

    catFindOneMock.mockResolvedValueOnce(mkCat({ isDefault: true }));
    expect((await request(app).patch("/api/categories/general").send({ name: "A" })).status).toBe(400);

    catFindOneMock.mockResolvedValueOnce(mkCat());
    expect((await request(app).patch("/api/categories/c1").send({ name: "" })).status).toBe(400);

    catFindOneMock.mockResolvedValueOnce(mkCat()).mockResolvedValueOnce(mkCat({ categoryId: "c2" }));
    expect((await request(app).patch("/api/categories/c1").send({ name: "Dup" })).status).toBe(409);

    const target = mkCat();
    catFindOneMock.mockResolvedValueOnce(target).mockResolvedValueOnce(null);
    const res = await request(app).patch("/api/categories/c1").send({ name: "Systems" });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe("Systems");
  });

  it("DELETE /:id validates destination, default guard, reassigns resources, and deletes", async () => {
    const app = makeApp();
    expect((await request(app).delete("/api/categories/c1").send({ destinationId: "c1" })).status).toBe(400);

    catFindOneMock.mockResolvedValueOnce(null).mockResolvedValueOnce(mkCat());
    expect((await request(app).delete("/api/categories/c1").send({ destinationId: "general" })).status).toBe(404);

    catFindOneMock.mockResolvedValueOnce(mkCat({ isDefault: true })).mockResolvedValueOnce(mkCat({ categoryId: "c2" }));
    expect((await request(app).delete("/api/categories/general").send({ destinationId: "c2" })).status).toBe(400);

    const delCat = mkCat({ categoryId: "c1" });
    catFindOneMock.mockResolvedValueOnce(delCat).mockResolvedValueOnce(mkCat({ categoryId: "general", isDefault: true }));
    resUpdateManyMock.mockResolvedValueOnce({});
    const res = await request(app).delete("/api/categories/c1").send({ destinationId: "general" });
    expect(res.status).toBe(200);
    expect(resUpdateManyMock).toHaveBeenCalledWith({ userId: "u-cat", categoryId: "c1" }, { $set: { categoryId: "general" } });
    expect(delCat.deleteOne).toHaveBeenCalled();
  });
});
