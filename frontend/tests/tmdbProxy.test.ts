import { describe, expect, test } from "bun:test";
import { createCatalogProxy, validateCatalogRequest } from "../dev/tmdbProxy";
const request = (path: string, method = "GET") =>
  new Request(`http://localhost/__dev/catalog${path}`, { method });
const ADMIN = "SHIORI_TEST_CREDENTIAL_NOT_A_REAL_KEY";

describe("restricted TMDB development proxy", () => {
  test.each([
    "/genre/movie/list",
    "/movie/popular",
    "/search/movie?query=Arrival",
    "/discover/movie?with_genres=28",
    "/movie/11",
    "/configuration",
    "/configuration/languages",
    "/watch/providers/movie?watch_region=IN",
  ])("allows approved GET %s", (path) =>
    expect(validateCatalogRequest(request(path)).path).toBe(path.split("?")[0]),
  );
  test.each([
    "/account",
    "/authentication/token/new",
    "/movie/0",
    "/movie/-1",
    "/movie/999999999999",
    "/search/movie",
    "/search/movie?query=a&query=b",
    "/search/movie?query=a&api_key=leak",
    "/movie/popular?include_adult=true",
    "/movie/popular?url=https://bad.invalid",
    "/discover/movie?with_genres=28|bad",
    "/watch/providers/movie?watch_region=invalid",
  ])("rejects unapproved operation/parameter %s", (path) =>
    expect(() => validateCatalogRequest(request(path))).toThrow(),
  );
  test("forces adult/video suppression and fixed catalogue pagination", () => {
    const parsed = validateCatalogRequest(
      request("/discover/movie?with_genres=28"),
    );
    expect(parsed.query.get("include_adult")).toBe("false");
    expect(parsed.query.get("include_video")).toBe("false");
    expect(parsed.query.get("page")).toBe("1");
  });
  test("mutations never reach TMDB", async () => {
    let calls = 0;
    const proxy = createCatalogProxy(ADMIN, (async () => {
      calls++;
      return Response.json({});
    }) as typeof fetch);
    expect((await proxy(request("/movie/11", "POST"))).status).toBe(405);
    expect(calls).toBe(0);
  });
  test("unconfigured catalogue is unavailable, not a fake response", async () => {
    const response = await createCatalogProxy("")(request("/movie/popular"));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("results");
  });
  test("credential travels only in upstream Authorization and never in the response or URL", async () => {
    let url = "",
      authorization = "";
    const proxy = createCatalogProxy(ADMIN, (async (
      input: string,
      init: RequestInit,
    ) => {
      url = input;
      authorization = new Headers(init.headers).get("Authorization") ?? "";
      return Response.json({
        api_key: ADMIN,
        results: [
          { id: 11, title: "Fixture", adult: false },
          { id: 12, adult: true },
        ],
      });
    }) as typeof fetch);
    const response = await proxy(request("/movie/popular"));
    const body = await response.text();
    expect(url).not.toContain(ADMIN);
    expect(url.startsWith("https://api.themoviedb.org/3/movie/popular?")).toBe(
      true,
    );
    expect(authorization).toBe(`Bearer ${ADMIN}`);
    expect(body).not.toContain(ADMIN);
    expect(JSON.parse(body).results).toHaveLength(1);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
  test("unauthorized upstream errors are sanitized without retrying", async () => {
    let calls = 0;
    const response = await createCatalogProxy(ADMIN, (async () => {
      calls++;
      return new Response(ADMIN, { status: 401 });
    }) as typeof fetch)(request("/movie/popular"));
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain(ADMIN);
    expect(calls).toBe(1);
  });
  test("rate limiting retries at most once and preserves a retry hint", async () => {
    let calls = 0;
    const proxy = createCatalogProxy(ADMIN, (async () => {
      calls++;
      return new Response("rate limited", { status: 429 });
    }) as typeof fetch);
    const response = await proxy(request("/movie/popular"));
    expect(calls).toBe(2);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("2");
  });
  test("a longer upstream Retry-After is respected without an immediate retry", async () => {
    let calls = 0;
    const response = await createCatalogProxy(ADMIN, (async () => {
      calls++;
      return new Response("busy", {
        status: 429,
        headers: { "Retry-After": "30" },
      });
    }) as typeof fetch)(request("/movie/popular"));
    expect(calls).toBe(1);
    expect(response.headers.get("Retry-After")).toBe("30");
  });
  test("successful upstream data is cached with expiry", async () => {
    let time = 0,
      calls = 0;
    const proxy = createCatalogProxy(
      ADMIN,
      (async () => {
        calls++;
        return Response.json({ genres: [] });
      }) as typeof fetch,
      () => time,
    );
    await proxy(request("/genre/movie/list"));
    await proxy(request("/genre/movie/list"));
    expect(calls).toBe(1);
    time = 300_001;
    await proxy(request("/genre/movie/list"));
    expect(calls).toBe(2);
  });
  test("network errors and cancelled requests cannot produce success", async () => {
    const failed = await createCatalogProxy(ADMIN, (async () => {
      throw Error(ADMIN);
    }) as typeof fetch)(request("/movie/popular"));
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain(ADMIN);
    const controller = new AbortController();
    controller.abort();
    const aborted = new Request(
      "http://localhost/__dev/catalog/movie/popular",
      { signal: controller.signal },
    );
    expect((await createCatalogProxy(ADMIN)(aborted)).status).toBe(499);
  });
});
