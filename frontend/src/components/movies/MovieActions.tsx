import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  hasPersonalMovieAdapter,
  readPersonalMovie,
  setPersonalMovie,
} from "../../features/app/app.services";
import {
  togglePersonalAction,
  type PersonalMovieAction,
  type PersonalMovieState,
} from "./movieActions.types";
interface Entry {
  value: PersonalMovieState;
  pending: boolean;
  error: string;
  loaded: boolean;
}
interface ActionContext {
  entries: Record<number, Entry>;
  available: boolean;
  preview: boolean;
  load: (id: number) => void;
  toggle: (id: number, action: PersonalMovieAction) => void;
}
const Context = createContext<ActionContext | null>(null);
const empty: Entry = { value: {}, pending: false, error: "", loaded: false };
export function MovieActionsProvider({
  preview,
  userId,
  children,
}: {
  preview: boolean;
  userId: string | null;
  children: ReactNode;
}) {
  const [entries, setEntries] = useState<Record<number, Entry>>({}),
    values = useRef(entries),
    locks = useRef(new Set<number>()),
    requested = useRef(new Set<number>()),
    controller = useRef(new AbortController());
  const available = preview || hasPersonalMovieAdapter();
  values.current = entries;
  useEffect(() => {
    controller.current = new AbortController();
    requested.current.clear();
    locks.current.clear();
    return () => controller.current.abort();
  }, []);
  const load = useCallback(
    (id: number) => {
      if (
        !userId ||
        preview ||
        !hasPersonalMovieAdapter() ||
        requested.current.has(id)
      )
        return;
      requested.current.add(id);
      const signal = controller.current.signal;
      void readPersonalMovie(userId, id, signal)
        .then((value) => {
          if (!signal.aborted)
            setEntries((all) => ({
              ...all,
              [id]: {
                value: value ?? {},
                pending: false,
                error: "",
                loaded: true,
              },
            }));
        })
        .catch(() => {
          if (!signal.aborted) {
            requested.current.delete(id);
            setEntries((all) => ({
              ...all,
              [id]: {
                ...empty,
                error:
                  "Your saved movie state could not be loaded. Reopen to retry.",
              },
            }));
          }
        });
    },
    [preview, userId],
  );
  const toggle = useCallback(
    (id: number, action: PersonalMovieAction) => {
      if (
        !available ||
        locks.current.has(id) ||
        action === "remind" ||
        action === "rewatch"
      )
        return;
      const current = values.current[id] ?? empty;
      if (!preview && !current.loaded) return;
      if (preview) {
        setEntries((all) => ({
          ...all,
          [id]: {
            value: togglePersonalAction(all[id]?.value ?? {}, action),
            loaded: true,
            pending: false,
            error: "",
          },
        }));
        return;
      }
      if (!userId) return;
      const signal = controller.current.signal;
      locks.current.add(id);
      setEntries((all) => ({
        ...all,
        [id]: { ...current, pending: true, error: "" },
      }));
      void setPersonalMovie(userId, id, action, !current.value[action], signal)
        .then((value) => {
          if (
            (value.like && value.dislike) ||
            !!value[action] !== !current.value[action]
          )
            throw new Error("Acknowledgement not confirmed.");
          if (!signal.aborted)
            setEntries((all) => ({
              ...all,
              [id]: { value, loaded: true, pending: false, error: "" },
            }));
        })
        .catch(() => {
          if (!signal.aborted) {
            requested.current.delete(id);
            setEntries((all) => ({
              ...all,
              [id]: {
                ...current,
                loaded: false,
                pending: false,
                error:
                  "Saving was not confirmed. Reopen details to reload the server state before trying again.",
              },
            }));
          }
        })
        .finally(() => locks.current.delete(id));
    },
    [available, preview, userId],
  );
  return (
    <Context.Provider value={{ entries, available, preview, load, toggle }}>
      {children}
    </Context.Provider>
  );
}
export function useMovieActions(id: number) {
  const context = useContext(Context);
  const load = context?.load;
  useEffect(() => {
    load?.(id);
  }, [id, load]);
  const entry = context?.entries[id] ?? empty;
  return {
    ...entry,
    preview: context?.preview ?? false,
    available: !!context?.available && (!!context.preview || entry.loaded),
    toggle: (action: PersonalMovieAction) => context?.toggle(id, action),
  };
}
export function WishlistButton({ id, title }: { id: number; title: string }) {
  const action = useMovieActions(id);
  return (
    <button
      type="button"
      className="member-save"
      aria-label={`${action.value.wishlist ? "Remove" : "Add"} ${title} ${action.value.wishlist ? "from" : "to"} wishlist${action.preview ? " in temporary preview" : ""}`}
      aria-pressed={!!action.value.wishlist}
      disabled={!action.available || action.pending}
      title={
        action.available
          ? action.preview
            ? "Temporary preview only"
            : "Wishlist"
          : "Account movie service not connected"
      }
      onClick={() => action.toggle("wishlist")}
    >
      {action.pending ? "…" : action.value.wishlist ? "✓" : "+"}
    </button>
  );
}
