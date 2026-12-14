import { describe, expect, test } from "bun:test";
import {
  adjacentStage,
  changeRegion,
  createPreferences,
  parsePreferences,
  preferenceSummary,
  toggleSelection,
} from "../src/features/onboarding/onboarding.model";
import {
  PREVIEW_STORAGE_KEY,
  readPreview,
  resolveOnboardingAccess,
  writePreview,
} from "../src/features/onboarding/onboarding.service";
import { dominantArtworkColor } from "../src/utils/artworkColor";
import type { ServerSession } from "../src/features/auth/auth.types";

describe("User Preferences state", () => {
  test("new drafts are open-discovery profiles with India as viewing region", () => {
    const p = createPreferences();
    expect(p.region).toBe("IN");
    expect(p.onboardingComplete).toBe(false);
    expect(preferenceSummary(p).label).toBe("Open discovery");
  });
  test("new drafts do not share array references", () => {
    const a = createPreferences();
    a.genreIds.push(28);
    expect(createPreferences().genreIds).toEqual([]);
  });
  test("select and remove favourites by ID without duplicates", () => {
    expect(toggleSelection(toggleSelection([], 10), 10)).toEqual([]);
    expect(toggleSelection([10], 20)).toEqual([10, 20]);
  });
  test("backward navigation does not erase chosen tastes", () => {
    const p = {
      ...createPreferences(),
      genreIds: [28],
      languageCodes: ["bn"],
      progress: { stage: "habits" as const },
    };
    const back = {
      ...p,
      progress: { stage: adjacentStage(p.progress.stage, -1) },
    };
    expect(back.genreIds).toEqual([28]);
    expect(back.languageCodes).toEqual(["bn"]);
    expect(back.progress.stage).toBe("taste");
  });
  test("stage navigation is bounded and all optional scenes can be skipped", () => {
    expect(adjacentStage("opening", -1)).toBe("opening");
    expect(adjacentStage("reveal", 1)).toBe("reveal");
    let stage = createPreferences().progress.stage;
    for (let i = 0; i < 4; i++) stage = adjacentStage(stage, 1);
    expect(stage).toBe("reveal");
  });
  test("a deterministic reveal is based on actual preferences", () => {
    const p = {
      ...createPreferences(),
      moodIds: ["wonder" as const],
      favouriteMovieIds: [11],
    };
    expect(preferenceSummary(p)).toEqual(preferenceSummary(p));
    expect(preferenceSummary(p).hasTaste).toBe(true);
    expect(preferenceSummary(p).selections).toBe(2);
    expect(Object.keys(preferenceSummary(p))).not.toContain("score");
  });
  test("regional providers are cleared only when region changes", () => {
    const p = { ...createPreferences(), providerIds: [8] };
    expect(changeRegion(p, "IN").providerIds).toEqual([8]);
    expect(changeRegion(p, "US").providerIds).toEqual([]);
  });
  test("malformed or future-version drafts are rejected", () => {
    expect(parsePreferences(null)).toBeNull();
    expect(parsePreferences({ version: 2 })).toBeNull();
  });
  test("untrusted stored values cannot create arbitrary stages or mood IDs", () => {
    const p = parsePreferences({
      version: 1,
      genreIds: [28, 28, -1, "35"],
      moodIds: ["psychological-score", "wonder"],
      progress: { stage: "admin" },
      region: "<script>",
      onboardingComplete: "true",
    });
    expect(p?.genreIds).toEqual([28]);
    expect(p?.moodIds).toEqual(["wonder"]);
    expect(p?.progress.stage).toBe("opening");
    expect(p?.region).toBe("IN");
    expect(p?.onboardingComplete).toBe(false);
  });
  test("preview storage is isolated/versioned and persists only preferences", () => {
    const entries = new Map<string, string>();
    const storage = {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => {
        entries.set(key, value);
      },
    };
    const draft = { ...createPreferences(), genreIds: [28] };
    writePreview(storage, draft);
    expect([...entries.keys()]).toEqual([PREVIEW_STORAGE_KEY]);
    expect(readPreview(storage).genreIds).toEqual([28]);
    expect(entries.get(PREVIEW_STORAGE_KEY)).not.toContain("userId");
  });
  test("corrupted storage fails to a fresh optional draft", () => {
    expect(readPreview({ getItem: () => "{" })).toEqual(createPreferences());
    expect(
      readPreview({
        getItem: () => {
          throw Error("blocked");
        },
      }),
    ).toEqual(createPreferences());
  });
  test("failed writes are not converted into success", () => {
    expect(() =>
      writePreview(
        {
          setItem: () => {
            throw Error("quota");
          },
        },
        createPreferences(),
      ),
    ).toThrow("quota");
  });
});
describe("member navigation", () => {
  test("anonymous access cannot enter authenticated onboarding", () =>
    expect(resolveOnboardingAccess(null)).toBe("login"));
  test("new and incomplete members enter or resume onboarding", () =>
    expect(
      resolveOnboardingAccess({
        kind: "member",
        userId: "fixture-member",
        onboardingComplete: false,
      }),
    ).toBe("onboarding"));
  test("completed members bypass onboarding", () =>
    expect(
      resolveOnboardingAccess({
        kind: "member",
        userId: "fixture-member",
        onboardingComplete: true,
      }),
    ).toBe("home"));
  test("administrators bypass member onboarding", () =>
    expect(
      resolveOnboardingAccess({ kind: "admin", userId: "fixture-admin" }),
    ).toBe("admin"));
  test("malformed completion flags cannot bypass the member gate", () =>
    expect(
      resolveOnboardingAccess({
        kind: "member",
        userId: "fixture-member",
        onboardingComplete: "true",
      } as unknown as ServerSession),
    ).toBe("login"));
});
describe("shared artwork sampling", () => {
  test("ignores transparent pixels, black borders and white highlights", () => {
    const color = dominantArtworkColor([
      0, 0, 0, 255, 255, 255, 255, 255, 0, 255, 0, 0, 220, 60, 30, 255,
    ]);
    expect(color).toBeDefined();
    expect(Math.round(color!.red / color!.weight)).toBe(220);
  });
  test("neutral artwork does not invent a saturated dominant colour", () =>
    expect(dominantArtworkColor([150, 150, 150, 255])).toBeUndefined());
});
