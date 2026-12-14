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
      return url.endsWith("/csrf")
        ? Response.json({ headerName: "X-XSRF-TOKEN", token: "masked-json-token" })
        : Response.json({ id: 12, role: "USER", onboardingComplete: false });
    }) as typeof fetch);

    await adapter.register({ fullName: "Member", email: "member@example.test", password: "password", acceptedTerms: true }, new AbortController().signal);
    expect(calls.map((call) => call.url)).toEqual(["/api/auth/csrf", "/api/auth/register"]);
    expect(calls.every((call) => call.init?.credentials === "include")).toBe(true);
    expect(new Headers(calls[1]?.init?.headers).get("X-XSRF-TOKEN")).toBe("raw+csrf=");
    expect(new Headers(calls[1]?.init?.headers).get("X-XSRF-TOKEN")).not.toBe("masked-json-token");
    expect(JSON.parse(String(calls[1]?.init?.body))).toEqual({ fullName: "Member", email: "member@example.test", password: "password", acceptedTerms: true });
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
});
