import { afterEach, describe, expect, test } from "bun:test";
import { createSpringAuthAdapter, readRawCsrfCookie } from "../src/features/auth/springAuthAdapter";

const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
afterEach(() => {
  if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
  else Reflect.deleteProperty(globalThis, "document");
});

describe("Spring member authentication CSRF cookie contract", () => {
  test("decodes the XSRF cookie and ignores similarly named cookies", () => {
    expect(readRawCsrfCookie("other=x; XSRF-TOKEN=raw%2Btoken%3D; later=y")).toBe("raw+token=");
    expect(readRawCsrfCookie("XSRF-TOKEN=%E0%A4%A")).toBeNull();
    expect(readRawCsrfCookie("XSRF-TOKEN-OLD=wrong")).toBeNull();
  });

  test("keeps the csrf bootstrap request and sends decoded cookie, not masked JSON token", async () => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "XSRF-TOKEN=raw%2Bcsrf%3D" } });
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const adapter = createSpringAuthAdapter((async (input, init) => {
      const url = String(input); calls.push({ url, init });
      if (url.endsWith("/csrf")) return Response.json({ headerName: "X-XSRF-TOKEN", token: "masked-json-token" });
      if (url.endsWith("/terms")) return Response.json({ version: "dev-v1", developmentOnly: true, notice: "Not legal terms." });
      return new Response(null, { status: 201 });
    }) as typeof fetch);

    const terms = await adapter.getRegistrationTerms?.(new AbortController().signal);
    expect(terms?.version).toBe("dev-v1");
    await adapter.register({ fullName: "Member", email: "member@example.test", password: "password", acceptedTerms: true, termsVersion: "dev-v1" }, new AbortController().signal);
    expect(calls.map((call) => call.url)).toEqual(["/api/auth/terms", "/api/auth/csrf", "/api/auth/register"]);
    expect(calls.every((call) => call.init?.credentials === "include")).toBe(true);
    expect(new Headers(calls[2]?.init?.headers).get("X-XSRF-TOKEN")).toBe("raw+csrf=");
    expect(new Headers(calls[2]?.init?.headers).get("X-XSRF-TOKEN")).not.toBe("masked-json-token");
    expect(JSON.parse(String(calls[2]?.init?.body))).toEqual({ fullName: "Member", email: "member@example.test", password: "password", acceptedTerms: true, termsVersion: "dev-v1" });
  });

  test("maps only the authoritative member session contract and sends email login fields", async () => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "XSRF-TOKEN=raw" } });
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const adapter = createSpringAuthAdapter((async (input, init) => {
      const url = String(input); calls.push({ url, init });
      if (url.endsWith("/csrf")) return Response.json({ headerName: "X-XSRF-TOKEN", token: "masked" });
      if (url.endsWith("/login")) return new Response(null, { status: 204 });
      return Response.json({ kind: "member", userId: "42", role: "USER", onboardingComplete: true });
    }) as typeof fetch);
    await adapter.memberSignIn({ identifier: { kind: "email", value: "  member@example.test " }, password: "short" }, new AbortController().signal);
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({ email: "member@example.test", password: "short" });
    expect(await adapter.getServerSession(new AbortController().signal)).toEqual({ kind: "member", userId: "42", onboardingComplete: true });
  });

  test("fails closed when raw cookie is missing despite csrf JSON token", async () => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "" } });
    let dispatched = false;
    const adapter = createSpringAuthAdapter((async (input) => {
      if (String(input).endsWith("/csrf")) return Response.json({ headerName: "X-XSRF-TOKEN", token: "masked" });
      dispatched = true; return Response.json({});
    }) as typeof fetch);
    await expect(adapter.memberSignIn({ identifier: { kind: "email", value: "m@example.test" }, password: "x" }, new AbortController().signal)).rejects.toThrow();
    expect(dispatched).toBe(false);
  });

  test("maps a CSRF 403 as a request rejection rather than account suspension", async () => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "XSRF-TOKEN=raw" } });
    const adapter = createSpringAuthAdapter((async (input) => String(input).endsWith("/csrf")
      ? Response.json({ headerName: "X-XSRF-TOKEN", token: "masked" })
      : Response.json({ code: "CSRF_REJECTED", message: "The security token expired. Refresh and try again." }, { status: 403 })) as typeof fetch);
    await expect(adapter.memberSignIn({ identifier: { kind: "email", value: "member@example.test" }, password: "pw" }, new AbortController().signal))
      .rejects.toThrow("The security token expired. Refresh and try again.");
  });

  test("uses the verified member identity before CSRF-protected server logout", async () => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "XSRF-TOKEN=raw%2Bcsrf" } });
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const adapter = createSpringAuthAdapter((async (input, init) => {
      const url = String(input); calls.push({ url, init });
      if (url.endsWith("/me")) return Response.json({ kind: "member", userId: "42", role: "USER", onboardingComplete: true });
      if (url.endsWith("/csrf")) return Response.json({ headerName: "X-XSRF-TOKEN", token: "masked" });
      return new Response(null, { status: 204 });
    }) as typeof fetch);
    await adapter.logout("42", new AbortController().signal);
    expect(calls.map((call) => call.url)).toEqual(["/api/auth/me", "/api/auth/csrf", "/api/auth/logout"]);
    expect(calls.every((call) => call.init?.credentials === "include")).toBe(true);
    expect(new Headers(calls[2]?.init?.headers).get("X-XSRF-TOKEN")).toBe("raw+csrf");
  });
});
