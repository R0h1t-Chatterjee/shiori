import { getAuthAdapter } from "../auth/auth.service";
import type { PasskeyManagementAdapter } from "../auth/passkeyManagement";
import type {
  PersonalMovieAction,
  PersonalMovieState,
} from "../../components/movies/movieActions.types";
/** Internal boundaries, not invented HTTP routes or backend DTOs. */
export interface MemberProfile {
  userId: string;
  displayName?: string;
  email?: string;
}
export interface AppAccountAdapter {
  profile(userId: string, signal: AbortSignal): Promise<MemberProfile>;
  /** Server must reject an unexpected member identity; termination is server-controlled. */
  logout(userId: string, signal: AbortSignal): Promise<void>;
}
export interface PersonalMovieAdapter {
  read(
    userId: string,
    movieId: number,
    signal: AbortSignal,
  ): Promise<PersonalMovieState>;
  set(
    userId: string,
    movieId: number,
    action: PersonalMovieAction,
    enabled: boolean,
    signal: AbortSignal,
  ): Promise<PersonalMovieState>;
}
let accounts: AppAccountAdapter | null = null,
  movies: PersonalMovieAdapter | null = null,
  passkeyManagement: PasskeyManagementAdapter | null = null;
const pendingWrites = new Map<string, Promise<unknown>>();
export const SESSION_CHANGED_EVENT = "shiori:member-session-changed";
export function notifyMemberSessionChanged() {
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}
function sessionChanged() {
  notifyMemberSessionChanged();
}
export function configureAppAccountAdapter(adapter: AppAccountAdapter | null) {
  accounts = adapter;
}
export function configurePersonalMovieAdapter(
  adapter: PersonalMovieAdapter | null,
) {
  movies = adapter;
}
export function configurePasskeyManagementAdapter(
  adapter: PasskeyManagementAdapter | null,
) {
  passkeyManagement = adapter;
}
export function getPasskeyManagementAdapter(): PasskeyManagementAdapter | null {
  return passkeyManagement ?? getAuthAdapter()?.passkeyManagement ?? null;
}
export function hasPasskeyManagementAdapter() {
  return getPasskeyManagementAdapter() !== null;
}
export function hasAccountAdapter() {
  return accounts !== null;
}
export function hasPersonalMovieAdapter() {
  return movies !== null;
}
export async function assertAppMember(userId: string, signal: AbortSignal) {
  const session = await getAuthAdapter()?.getServerSession(signal);
  signal.throwIfAborted();
  if (
    session?.kind !== "member" ||
    session.userId !== userId ||
    !session.onboardingComplete
  ) {
    sessionChanged();
    throw new Error("Member session changed.");
  }
}
export async function loadAccount(userId: string, signal: AbortSignal) {
  await assertAppMember(userId, signal);
  if (!accounts) return null;
  const result = await accounts.profile(userId, signal);
  await assertAppMember(userId, signal);
  if (result.userId !== userId) throw new Error("Account identity mismatch.");
  return result;
}
export async function logoutMember(userId: string, signal: AbortSignal) {
  await assertAppMember(userId, signal);
  if (!accounts) throw new Error("Server logout is not connected.");
  // Closing a dialog is not a rollback of a dispatched server logout.
  const durableSignal = new AbortController().signal;
  try {
    await accounts.logout(userId, durableSignal);
    const session = await getAuthAdapter()?.getServerSession(durableSignal);
    if (session) throw new Error("The server has not confirmed sign out.");
    signal.throwIfAborted();
  } finally {
    sessionChanged();
  }
}
export async function readPersonalMovie(
  userId: string,
  movieId: number,
  signal: AbortSignal,
) {
  await pendingWrites.get(`${userId}:${movieId}`)?.catch(() => undefined);
  await assertAppMember(userId, signal);
  if (!movies) return null;
  const result = await movies.read(userId, movieId, signal);
  await assertAppMember(userId, signal);
  return result;
}
export async function setPersonalMovie(
  userId: string,
  movieId: number,
  action: PersonalMovieAction,
  enabled: boolean,
  signal: AbortSignal,
) {
  const key = `${userId}:${movieId}`,
    previous = pendingWrites.get(key) ?? Promise.resolve();
  const result = previous
    .catch(() => undefined)
    .then(async () => {
      await assertAppMember(userId, signal);
      if (!movies) throw new Error("Personal movie saving is not connected.");
      const value = await movies.set(
        userId,
        movieId,
        action,
        enabled,
        new AbortController().signal,
      );
      await assertAppMember(userId, signal);
      return value;
    });
  const tail = result.then(
    () => undefined,
    () => undefined,
  );
  pendingWrites.set(key, tail);
  void tail.then(() => {
    if (pendingWrites.get(key) === tail) pendingWrites.delete(key);
  });
  return result;
}
