import {
  STAGES,
  type OnboardingPreferences,
  type OnboardingStage,
  type MoodId,
  type ViewingCompany,
} from "./onboarding.types";

export const MOODS: {
  id: MoodId;
  label: string;
  detail: string;
  color: string;
  symbol: string;
}[] = [
  {
    id: "wonder",
    label: "A sense of wonder",
    detail: "New worlds. Bigger possibilities.",
    color: "var(--cyan)",
    symbol: "✧",
  },
  {
    id: "adrenaline",
    label: "An adrenaline rush",
    detail: "Keep me on the edge of my seat.",
    color: "var(--orange)",
    symbol: "↗",
  },
  {
    id: "comfort",
    label: "Something comforting",
    detail: "A familiar feeling to come home to.",
    color: "var(--amber)",
    symbol: "☀",
  },
  {
    id: "intrigue",
    label: "A little mystery",
    detail: "Let me connect the dots.",
    color: "var(--blue)",
    symbol: "◈",
  },
  {
    id: "laughter",
    label: "A good laugh",
    detail: "Lighten the mood. Share the moment.",
    color: "var(--lime)",
    symbol: "⌣",
  },
  {
    id: "reflection",
    label: "Something that stays",
    detail: "Stories worth thinking about.",
    color: "var(--mint)",
    symbol: "◎",
  },
];
export const ACTS = [
  "The Opening Scene",
  "Discover Your Taste",
  "Your Cinema Habits",
  "Your User Preferences",
];
export const ACT_FOR_STAGE: Record<OnboardingStage, number> = {
  opening: 0,
  genres: 1,
  taste: 1,
  habits: 2,
  reveal: 3,
};
export function createPreferences(): OnboardingPreferences {
  return {
    version: 1,
    genreIds: [],
    languageCodes: [],
    moodIds: [],
    favouriteMovieIds: [],
    runtime: "any",
    company: [],
    providerIds: [],
    region: "IN",
    progress: { stage: "opening" },
    onboardingComplete: false,
  };
}
export function toggleSelection<T>(values: readonly T[], value: T): T[] {
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}
export function adjacentStage(
  stage: OnboardingStage,
  direction: -1 | 1,
): OnboardingStage {
  return (
    STAGES[
      Math.max(
        0,
        Math.min(STAGES.length - 1, STAGES.indexOf(stage) + direction),
      )
    ] ?? "opening"
  );
}
export function parsePreferences(value: unknown): OnboardingPreferences | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (data.version !== 1) return null;
  const initial = createPreferences();
  const ids = (v: unknown) =>
    Array.isArray(v)
      ? [
          ...new Set(
            v.filter(
              (n): n is number => Number.isSafeInteger(n) && Number(n) > 0,
            ),
          ),
        ].slice(0, 200)
      : [];
  const strings = (v: unknown) =>
    Array.isArray(v)
      ? [...new Set(v.filter((s): s is string => typeof s === "string"))].slice(
          0,
          200,
        )
      : [];
  const progress = data.progress as Record<string, unknown> | null;
  return {
    ...initial,
    genreIds: ids(data.genreIds),
    favouriteMovieIds: ids(data.favouriteMovieIds),
    providerIds: ids(data.providerIds),
    languageCodes: strings(data.languageCodes).filter((s) =>
      /^[a-z]{2,3}$/.test(s),
    ),
    moodIds: strings(data.moodIds).filter((s): s is MoodId =>
      MOODS.some((m) => m.id === s),
    ),
    company: strings(data.company).filter((s): s is ViewingCompany =>
      ["solo", "friends", "family", "partner"].includes(s),
    ),
    runtime: ["any", "short", "feature", "epic"].includes(String(data.runtime))
      ? (data.runtime as OnboardingPreferences["runtime"])
      : "any",
    region:
      typeof data.region === "string" && /^[A-Z]{2}$/.test(data.region)
        ? data.region
        : "IN",
    progress: {
      stage: STAGES.includes(progress?.stage as OnboardingStage)
        ? (progress?.stage as OnboardingStage)
        : "opening",
    },
    onboardingComplete: data.onboardingComplete === true,
  };
}
export function changeRegion(
  draft: OnboardingPreferences,
  region: string,
): OnboardingPreferences {
  return {
    ...draft,
    region,
    providerIds: region === draft.region ? draft.providerIds : [],
    onboardingComplete: false,
  };
}
export function preferenceSummary(draft: OnboardingPreferences) {
  const hasTaste =
    draft.genreIds.length +
      draft.languageCodes.length +
      draft.moodIds.length +
      draft.favouriteMovieIds.length +
      draft.company.length +
      draft.providerIds.length >
      0 || draft.runtime !== "any";
  return {
    title: hasTaste
      ? "Your taste. A world of stories."
      : "An open mind. An open screen.",
    label: hasTaste ? "A profile shaped by your choices" : "Open discovery",
    hasTaste,
    selections:
      draft.genreIds.length +
      draft.languageCodes.length +
      draft.moodIds.length +
      draft.favouriteMovieIds.length,
  };
}
