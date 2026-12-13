import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthGlass } from "../src/features/auth/AuthGlass";
import { AuthForm } from "../src/features/auth/AuthForm";
import { PasskeyPanel } from "../src/features/auth/PasskeyPanel";
import {
  DEFAULT_PASSWORD_POLICY,
  hasErrors,
  identify,
  normalizePhone,
  passwordIssue,
  validateForm,
} from "../src/features/auth/auth.validation";
import {
  ditherCells,
  galleryMovies,
  MAX_SPIRAL_POSTERS,
  scrollProgress,
  spiralPose,
} from "../src/features/landing/eclipse.model";
import type { CatalogMovie } from "../src/services/movieCatalog/movieCatalog.types";

const movie = (id: number): CatalogMovie => ({
  id,
  title: `Fixture ${id}`,
  year: "2000",
  posterUrl: `https://image.tmdb.org/t/p/w342/fixture${id}.jpg`,
  backdropUrl: null,
  genreIds: [],
  language: "en",
});
const data = (values: Record<string, string>) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  return form;
};
const draft = {
  fullName: "",
  email: "",
  identifier: "",
  phone: "",
  country: "IN" as const,
};
const props = {
  active: true,
  draft,
  onDraftChange: () => {},
  onForgot: () => {},
  onPasskey: () => {},
};

describe("ECLIPSE bounded helical motion", () => {
  test("catalogue posters are unique, valid, bounded and never synthesized", () => {
    const items = [
      movie(1),
      movie(1),
      { ...movie(2), posterUrl: null },
      movie(-1),
      ...Array.from({ length: 30 }, (_, i) => movie(i + 3)),
    ];
    const output = galleryMovies(items);
    expect(output).toHaveLength(MAX_SPIRAL_POSTERS);
    expect(new Set(output.map((m) => m.id)).size).toBe(output.length);
    expect(output.every((m) => m.id > 0 && m.posterUrl)).toBe(true);
    expect(galleryMovies([])).toEqual([]);
  });
  test("native scroll maps to bounded progress with no wrap or jumps", () => {
    expect(scrollProgress(100, 900)).toBe(0);
    expect(scrollProgress(-450, 900)).toBe(0.5);
    expect(scrollProgress(-1800, 900)).toBe(1);
    expect(scrollProgress(0, 0)).toBe(0);
    expect(scrollProgress(NaN, 1)).toBe(0);
  });
  test("every poster has continuous real depth, stable identity and restrained rotation", () => {
    for (let index = 0; index < MAX_SPIRAL_POSTERS; index++) {
      let previous = spiralPose(index, MAX_SPIRAL_POSTERS, 0);
      for (let step = 1; step <= 100; step++) {
        const next = spiralPose(index, MAX_SPIRAL_POSTERS, step / 100);
        expect(next.x).toBe(previous.x);
        expect(Math.abs(next.y - previous.y)).toBeLessThan(0.02);
        expect(Math.abs(next.z - previous.z)).toBeLessThan(0.02);
        expect(Math.abs(next.yaw)).toBeLessThan(0.44);
        previous = next;
      }
    }
    const depth = Array.from(
      { length: 14 },
      (_, i) => spiralPose(i, 14, 0.5).z,
    );
    expect(Math.max(...depth) - Math.min(...depth)).toBeGreaterThan(3);
  });
  test("dither pattern is deterministic, bounded, finite and short lived", () => {
    const cells = ditherCells();
    expect(cells).toEqual(ditherCells());
    expect(ditherCells(1000)).toHaveLength(160);
    expect(ditherCells(-5)).toEqual([]);
    expect(
      cells.every(
        (cell) => cell.x >= 0 && cell.x <= 1 && cell.delay + 0.95 < 1.4,
      ),
    ).toBe(true);
  });
});

describe("PRISM V3 keeps authentication validation and semantics", () => {
  test("unified identifiers normalize valid international phones and reject extensions", () => {
    expect(identify(" member@example.com ", "IN")).toEqual({
      kind: "email",
      value: "member@example.com",
    });
    expect(identify("9876543210", "IN")).toEqual({
      kind: "phone",
      value: "+919876543210",
    });
    expect(normalizePhone("+442079460018", "IN")).toBe("+442079460018");
    expect(normalizePhone("+442079460018 ext 123", "IN")).toBeNull();
    expect(identify("bad@example", "IN")).toBeNull();
  });
  test("registration validates required fields and optional phone, matching passwords and terms", () => {
    const form = data({
      fullName: "Member",
      email: "member@example.com",
      phone: "9876543210",
      password: "A valid long passphrase",
      confirmation: "A valid long passphrase",
      terms: "on",
    });
    expect(
      hasErrors(validateForm(form, "signup", "IN", DEFAULT_PASSWORD_POLICY)),
    ).toBe(false);
    form.set("confirmation", "different");
    form.delete("terms");
    form.set("phone", "123");
    const errors = validateForm(form, "signup", "IN", DEFAULT_PASSWORD_POLICY);
    expect(errors.confirmation).toBeDefined();
    expect(errors.terms).toBeDefined();
    expect(errors.phone).toBeUndefined();
    form.delete("phone");
    expect(validateForm(form, "signup", "IN", DEFAULT_PASSWORD_POLICY).phone).toBeUndefined();
    expect(
      Object.keys(
        validateForm(new FormData(), "signup", "IN", DEFAULT_PASSWORD_POLICY),
      ),
    ).toEqual(
      expect.arrayContaining([
        "fullName",
        "email",
        "password",
        "confirmation",
        "terms",
      ]),
    );
  });
  test("password policy counts Unicode codepoints and recovery/admin remain separate", () => {
    expect(passwordIssue("1234567", DEFAULT_PASSWORD_POLICY)).toBeDefined();
    expect(passwordIssue("12345678", DEFAULT_PASSWORD_POLICY)).toBeUndefined();
    expect(passwordIssue("🎬".repeat(19), DEFAULT_PASSWORD_POLICY)).toBeDefined();
    expect(passwordIssue("🎬".repeat(18), DEFAULT_PASSWORD_POLICY)).toBeUndefined();
    expect(
      passwordIssue("🎬".repeat(15), DEFAULT_PASSWORD_POLICY),
    ).toBeUndefined();
    expect(
      passwordIssue("x".repeat(129), DEFAULT_PASSWORD_POLICY),
    ).toBeDefined();
    expect(
      validateForm(
        data({ email: "member@example.com" }),
        "forgot",
        "IN",
        DEFAULT_PASSWORD_POLICY,
      ),
    ).toEqual({});
    expect(
      hasErrors(
        validateForm(
          data({ email: "member@example.com" }),
          "admin",
          "IN",
          DEFAULT_PASSWORD_POLICY,
        ),
      ),
    ).toBe(true);
    expect(
      hasErrors(
        validateForm(
          data({
            password: "A valid long passphrase",
            confirmation: "different",
          }),
          "reset",
          "IN",
          DEFAULT_PASSWORD_POLICY,
        ),
      ),
    ).toBe(true);
  });
  test("matte shell uses natural content and makes outgoing content inert", () => {
    const output = renderToStaticMarkup(
      <AuthGlass view="signup" phase="exit">
        <button>Submit</button>
      </AuthGlass>,
    );
    expect(output).toContain('inert=""');
    expect(output).not.toContain("<svg");
    expect(output).not.toContain("height:");
    expect(output).not.toContain("prism-optics");
  });
  test("member registration has only required fields and accessible password controls", () => {
    const output = renderToStaticMarkup(<AuthForm {...props} mode="signup" />);
    for (const name of [
      "fullName",
      "email",
      "password",
      "confirmation",
      "terms",
    ])
      expect(output).toContain(`name="${name}"`);
    expect(output).not.toContain('name="phone"');
    expect(output).not.toContain('name="country"');
    expect(output).toContain('aria-label="Show new password"');
    expect(output).toContain('aria-label="Show confirm password"');
  });
  test("passkey activation remains a native non-submitting button", () => {
    const output = renderToStaticMarkup(<AuthForm {...props} mode="signin" />);
    expect(output).toContain('type="button"');
    expect(output).toContain("Sign in with passkey");
    expect(output).not.toContain("onkeydown");
  });
  test("administrator form cannot register, choose a role, use QR or Google", () => {
    const output = renderToStaticMarkup(<AuthForm {...props} mode="admin" />);
    expect(output).toContain("Administrator email");
    for (const text of [
      "Scan a QR",
      "Continue with Google",
      'name="role"',
      'name="phone"',
      'name="terms"',
    ])
      expect(output).not.toContain(text);
  });
  test("passkey preview stays non-authenticating and offers password fallback", () => {
    const output = renderToStaticMarkup(
      <PasskeyPanel active preview reduced onBack={() => {}} />,
    );
    expect(output).toContain("Development preview");
    expect(output).toContain("Continue with passkey · unavailable");
    expect(output).toContain("disabled");
    expect(output).toContain("Use password instead");
    expect(output).not.toContain("DEMO");
  });
});
