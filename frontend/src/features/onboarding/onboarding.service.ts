import { getAuthAdapter } from "../auth/auth.service";
import type { ServerSession } from "../auth/auth.types";
import { createPreferences, parsePreferences } from "./onboarding.model";
import type {
  OnboardingPreferenceAdapter,
  OnboardingPreferences,
  PreferenceSnapshot,
} from "./onboarding.types";

export const PREVIEW_STORAGE_KEY = import.meta.env.PROD
  ? ""
  : "shiori.movie-preferences.preview.v1";
let adapter: OnboardingPreferenceAdapter | null = null;
const mutationQueues = new Map<string, Promise<unknown>>();
function serializeMutation<T>(
  userId: string,
  work: () => Promise<T>,
): Promise<T> {
  const previous = mutationQueues.get(userId) ?? Promise.resolve();
  const result = previous.catch(() => undefined).then(work);
  const tail = result.then(
    () => undefined,
    () => undefined,
  );
  mutationQueues.set(userId, tail);
  void tail.then(() => {
    if (mutationQueues.get(userId) === tail) mutationQueues.delete(userId);
  });
  return result;
}
export class PreferenceError extends Error {}
export function publicPreferenceError(error: unknown) {
  return error instanceof PreferenceError
    ? error.message
    : "Your preferences could not be saved. Please retry; completion has not been confirmed.";
}
export function configureOnboardingPreferences(
  value: OnboardingPreferenceAdapter | null,
) {
  adapter = value;
}
export function hasPreferenceAdapter() {
  return adapter !== null;
}
export function resolveOnboardingAccess(
  session: ServerSession | null,
): "login" | "admin" | "home" | "onboarding" {
  if (!session || typeof session.userId !== "string" || !session.userId.trim())
    return "login";
  if (session.kind === "admin") return "admin";
  if (
    session.kind !== "member" ||
    typeof session.onboardingComplete !== "boolean"
  )
    return "login";
  return session.onboardingComplete ? "home" : "onboarding";
}
export async function currentMember(signal: AbortSignal) {
  const auth = getAuthAdapter();
  return auth ? auth.getServerSession(signal) : null;
}
async function assertMember(userId: string, signal: AbortSignal) {
  const session = await currentMember(signal);
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
  if (
    session?.kind !== "member" ||
    session.userId !== userId ||
    typeof session.onboardingComplete !== "boolean"
  )
    throw new PreferenceError(
      "Your member session has changed. Sign in again before saving.",
    );
  return session;
}
function checkedSnapshot(snapshot: PreferenceSnapshot, userId: string) {
  const preferences = parsePreferences(snapshot?.preferences);
  if (snapshot?.userId !== userId || !preferences)
    throw new PreferenceError(
      "The saved preference response could not be confirmed.",
    );
  return preferences;
}
export async function loadMemberPreferences(
  userId: string,
  signal: AbortSignal,
) {
  await assertMember(userId, signal);
  if (!adapter)
    throw new PreferenceError(
      "Preference saving is not connected yet. Changes remain in this page only.",
    );
  const snapshot = await adapter.load(userId, signal);
  await assertMember(userId, signal);
  return snapshot ? checkedSnapshot(snapshot, userId) : createPreferences();
}
export async function saveMemberPreferences(
  userId: string,
  draft: OnboardingPreferences,
  signal: AbortSignal,
) {
  return serializeMutation(userId, async () => {
    await assertMember(userId, signal);
    if (!adapter)
      throw new PreferenceError(
        "Preference saving is not connected yet. Your draft has not been saved to an account.",
      );
    // Cancelling interest in a response is not a rollback of a durable write.
    // Once dispatched, settle the adapter operation before another mutation.
    const result = await adapter.saveDraft(
      userId,
      { ...draft, onboardingComplete: false },
      new AbortController().signal,
    );
    await assertMember(userId, signal);
    return checkedSnapshot(result, userId);
  });
}
export async function completeMemberPreferences(
  userId: string,
  draft: OnboardingPreferences,
  signal: AbortSignal,
) {
  return serializeMutation(userId, async () => {
    await assertMember(userId, signal);
    if (!adapter)
      throw new PreferenceError(
        "Account preference saving is not available yet. Nothing has been marked complete.",
      );
    const saved = checkedSnapshot(
      await adapter.complete(userId, draft, new AbortController().signal),
      userId,
    );
    const session = await assertMember(userId, signal);
    if (!saved.onboardingComplete || !session.onboardingComplete)
      throw new PreferenceError(
        "Your server has not confirmed onboarding completion. Please retry.",
      );
    return saved;
  });
}
export function readPreview(
  storage: Pick<Storage, "getItem">,
): OnboardingPreferences {
  if (import.meta.env.PROD)
    throw new PreferenceError(
      "Development preview is unavailable in production.",
    );
  try {
    return (
      parsePreferences(
        JSON.parse(storage.getItem(PREVIEW_STORAGE_KEY) ?? "null"),
      ) ?? createPreferences()
    );
  } catch {
    return createPreferences();
  }
}
export function writePreview(
  storage: Pick<Storage, "setItem">,
  draft: OnboardingPreferences,
) {
  if (import.meta.env.PROD)
    throw new PreferenceError(
      "Development preview is unavailable in production.",
    );
  storage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(draft));
}
