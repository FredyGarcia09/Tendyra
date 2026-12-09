import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "./api";

function res(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/problem+json" },
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  document.cookie = "tendyra_csrf=tok123";
});

describe("apiFetch", () => {
  it("envía X-CSRF-Token solo en métodos mutantes y credentials include", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockImplementation(() => Promise.resolve(res(200, {})));
    await apiFetch("/x", { method: "POST", body: {} });
    await apiFetch("/x");
    const post = f.mock.calls[0]?.[1] as RequestInit;
    const get = f.mock.calls[1]?.[1] as RequestInit;
    expect((post.headers as Record<string, string>)["X-CSRF-Token"]).toBe("tok123");
    expect((get.headers as Record<string, string>)["X-CSRF-Token"]).toBeUndefined();
    expect(post.credentials).toBe("include");
  });

  it("401 simultáneos comparten un solo refresh y reintentan", async () => {
    let refreshes = 0;
    const seen = new Set<string>();
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        refreshes++;
        return Promise.resolve(res(204));
      }
      if (!seen.has(url)) {
        seen.add(url);
        return Promise.resolve(res(401, { type: "u", title: "No autorizado", status: 401 }));
      }
      return Promise.resolve(res(200, { ok: true }));
    });
    const out = await Promise.all([apiFetch("/a"), apiFetch("/b"), apiFetch("/c")]);
    expect(out).toHaveLength(3);
    expect(refreshes).toBe(1);
  });

  it("mapea problem+json a ApiError", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(res(409, { type: "t", title: "Conflicto", status: 409, detail: "dup" })),
    );
    await expect(apiFetch("/x")).rejects.toBeInstanceOf(ApiError);
    await expect(apiFetch("/x")).rejects.toMatchObject({ status: 409, message: "dup" });
  });
});
