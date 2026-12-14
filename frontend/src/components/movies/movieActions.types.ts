export type PersonalMovieAction =
  "like" | "dislike" | "wishlist" | "watched" | "rewatch" | "remind";
export type PersonalMovieState = Partial<Record<PersonalMovieAction, boolean>>;
/** Personal preferences only: never Cinema Arena ballots. */
export function togglePersonalAction(
  state: PersonalMovieState,
  action: PersonalMovieAction,
): PersonalMovieState {
  const next = { ...state, [action]: !state[action] };
  if (next.like && action === "like") next.dislike = false;
  if (next.dislike && action === "dislike") next.like = false;
  return next;
}
