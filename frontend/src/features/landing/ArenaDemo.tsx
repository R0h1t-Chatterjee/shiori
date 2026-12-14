import { useEffect, useReducer, useRef, useState } from "react";

import {
  answeredCount,
  arenaDemoReducer,
  createArenaDemoState,
  DEMO_BAN_THRESHOLD,
  DEMO_MEMBER_COUNT,
  DEMO_MOVIES,
  DEMO_PEER_BAN_APPROVALS,
  hasCompleteDemoBallot,
  movieTitle,
  priorityCount,
  readBallotEntry,
} from "./arenaDemoModel";
import type { HeroArtwork } from "./heroArtwork";

type DemoView = "deck" | "ballot" | "outcomes";

type Scenario = "single" | "final-cut" | "repair" | "no-match" | "tie";

type OutcomeStep =
  | "start"
  | "final-vote"
  | "repair"
  | "result"
  | "confirmed"
  | "no-match"
  | "tie-pending";

const VOTE_OPTIONS = [
  { value: "YES", description: "Willing to watch" },
  { value: "MAYBE", description: "Open to watching" },
  { value: "NO", description: "Do not want to watch" },
] as const;

const SCENARIOS: {
  id: Scenario;
  label: string;
  description: string;
}[] = [
  {
    id: "single",
    label: "One accepted movie",
    description: "One eligible movie remains and is selected automatically.",
  },
  {
    id: "final-cut",
    label: "Final Cut",
    description: "Two scripted finalists enter a private head-to-head vote.",
  },
  {
    id: "repair",
    label: "Decision Conclusion finds a match",
    description:
      "No initial movie is accepted. The sample Decision Conclusion finds an alternative.",
  },
  {
    id: "no-match",
    label: "No Match",
    description: "The sample Decision Conclusion ends without a shared selection.",
  },
  {
    id: "tie",
    label: "Final Cut tie",
    description: "A tied result waits for a defined tie-resolution process.",
  },
];

function DemoArtwork({ movie }: { movie: HeroArtwork }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="arena-artwork">
      {!failed && movie.imageUrl ? (
        <img
          src={movie.imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span>SHIORI 栞</span>
      )}
    </div>
  );
}

function OutcomeExplorer() {
  const [scenario, setScenario] = useState<Scenario>("single");
  const [step, setStep] = useState<OutcomeStep>("start");
  const [finalVote, setFinalVote] = useState("");

  const resultRef = useRef<HTMLDivElement>(null);
  const focusNextResult = useRef(false);

  useEffect(() => {
    if (!focusNextResult.current) return;

    focusNextResult.current = false;
    resultRef.current?.focus({ preventScroll: true });
  }, [step]);

  function advance(next: OutcomeStep) {
    focusNextResult.current = true;
    setStep(next);
  }

  function changeScenario(next: Scenario) {
    focusNextResult.current = false;
    setScenario(next);
    setStep("start");
    setFinalVote("");
  }

  function playScenario() {
    if (scenario === "single") {
      advance("result");
    } else if (scenario === "final-cut" || scenario === "tie") {
      advance("final-vote");
    } else {
      advance("repair");
    }
  }

  const selectedScenario = SCENARIOS.find((item) => item.id === scenario);

  const finalists = DEMO_MOVIES.filter(
    (movie) => movie.id === "arrival-2016" || movie.id === "spider-verse-2018",
  );

  const winnerId =
    scenario === "single"
      ? "arrival-2016"
      : scenario === "repair"
        ? "spirited-away-2001"
        : "spider-verse-2018";

  const winner = DEMO_MOVIES.find((movie) => movie.id === winnerId);

  return (
    <div className="arena-outcomes">
      <h3>Explore sample outcomes</h3>
      <div className="arena-callout">
        <strong>Scripted outcomes</strong>
        <p>
          These examples are independent of your practice ballot. They
          illustrate session transitions without calculating acceptance,
          rankings or a real winner.
        </p>
      </div>

      <label className="arena-field">
        <span>Choose an outcome to explore</span>
        <select
          value={scenario}
          onChange={(event) => {
            const next = SCENARIOS.find(
              (item) => item.id === event.target.value,
            );

            if (next) changeScenario(next.id);
          }}
        >
          {SCENARIOS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>

      <div ref={resultRef} className="arena-outcome-stage" tabIndex={-1}>
        {step === "start" && (
          <>
            <p className="arena-kicker">Sample scenario</p>
            <h4>{selectedScenario?.label}</h4>
            <p>{selectedScenario?.description}</p>
            <button
              type="button"
              className="arena-button is-primary"
              onClick={playScenario}
            >
              Explore this scenario
            </button>
          </>
        )}

        {step === "final-vote" && (
          <>
            <p className="arena-kicker">Final Cut preview</p>
            <h4>Two finalists. One private choice.</h4>
            <p>
              Choose one finalist for your practice vote. Other members’
              individual votes stay hidden.
            </p>

            <fieldset className="arena-finalists">
              <legend>Your Final Cut vote</legend>

              {finalists.map((movie) => (
                <label
                  key={movie.id}
                  className={`arena-finalist ${
                    finalVote === movie.id ? "is-selected" : ""
                  }`}
                >
                  <DemoArtwork movie={movie} />
                  <span>
                    <input
                      type="radio"
                      name="arena-final-cut"
                      value={movie.id}
                      checked={finalVote === movie.id}
                      onChange={() => setFinalVote(movie.id)}
                    />
                    {movie.title}
                  </span>
                </label>
              ))}
            </fieldset>

            <button
              type="button"
              className="arena-button is-primary"
              disabled={!finalVote}
              onClick={() =>
                advance(scenario === "tie" ? "tie-pending" : "result")
              }
            >
              Lock demo Final Cut vote
            </button>
          </>
        )}

        {step === "repair" && (
          <>
            <p className="arena-kicker">Decision Conclusion preview</p>
            <h4>Try another direction.</h4>
            <p>
              This scripted round has no accepted movie. Decision Conclusion
              explores alternative recommendations.
            </p>
            <ul className="arena-simple-list">
              <li>{movieTitle("spirited-away-2001")}</li>
              <li>{movieTitle("grand-budapest-hotel-2014")}</li>
            </ul>
            <p className="arena-help">
              These are sample alternatives. This preview does not define
              production decision rules.
            </p>
            <button
              type="button"
              className="arena-button is-primary"
              onClick={() =>
                advance(scenario === "no-match" ? "no-match" : "result")
              }
            >
              {scenario === "no-match"
                ? "Show No Match outcome"
                : "Show matching movie"}
            </button>
          </>
        )}

        {step === "result" && (
          <>
            <p className="arena-kicker">Scripted collective result</p>

            {winner && <DemoArtwork movie={winner} />}

            <h4>{movieTitle(winnerId)}</h4>

            <p>
              {scenario === "single"
                ? "The only accepted movie is selected automatically in this example."
                : scenario === "repair"
                  ? "The sample repair scenario reaches this selection."
                  : "The scripted group result selects this finalist independently of your practice vote."}
            </p>

            {finalVote && (
              <p className="arena-help">
                Your private practice vote: {movieTitle(finalVote)}.
              </p>
            )}

            <div className="arena-callout">
              <strong>Host confirmation preview</strong>
              <p>
                The winner is already fixed. The host can confirm the
                movie-night plan without replacing the selected movie.
              </p>
            </div>

            <button
              type="button"
              className="arena-button is-primary"
              onClick={() => advance("confirmed")}
            >
              Confirm selected movie · host preview
            </button>
          </>
        )}

        {step === "confirmed" && (
          <>
            <p className="arena-kicker">Preview complete</p>
            <h4>One choice, shared with everyone.</h4>
            <p>
              {movieTitle(winnerId)} is confirmed in this demonstration. Group
              notification is simulated; no room or member account was
              contacted.
            </p>
            <button
              type="button"
              className="arena-button"
              onClick={() => advance("start")}
            >
              Replay scenario
            </button>
          </>
        )}

        {step === "no-match" && (
          <>
            <p className="arena-kicker">Scripted outcome</p>
            <h4>No Match.</h4>
            <p>
              This example ends without a shared selection. The system does not
              force a movie on the group.
            </p>
            <button
              type="button"
              className="arena-button"
              onClick={() => advance("start")}
            >
              Replay scenario
            </button>
          </>
        )}

        {step === "tie-pending" && (
          <>
            <p className="arena-kicker">Scripted Final Cut tie</p>
            <h4>The result needs tie resolution.</h4>
            <p>
              No winner is assigned here. The production tie-resolution rules
              still need to be finalized, and the host cannot override the
              result.
            </p>
            <button
              type="button"
              className="arena-button"
              onClick={() => advance("start")}
            >
              Replay scenario
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function ArenaDemo() {
  const [state, dispatch] = useReducer(
    arenaDemoReducer,
    undefined,
    createArenaDemoState,
  );

  const [view, setView] = useState<DemoView>("deck");
  const [nominee, setNominee] = useState("");
  const [activeMovieId, setActiveMovieId] = useState("");

  const panelRef = useRef<HTMLDivElement>(null);

  const panelKey = [view, state.phase, state.ban?.status ?? "none"].join(":");

  const previousPanel = useRef(panelKey);

  useEffect(() => {
    if (previousPanel.current === panelKey) return;

    previousPanel.current = panelKey;
    panelRef.current?.focus({ preventScroll: true });
  }, [panelKey]);

  const nominating = state.phase === "nominating";
  const pendingBan = state.ban?.status === "pending";
  const priorities = priorityCount(state);
  const answered = answeredCount(state);
  const complete = hasCompleteDemoBallot(state);

  const availableMovies = DEMO_MOVIES.filter(
    (movie) =>
      !state.bannedIds.includes(movie.id) &&
      !state.deck.some((item) => item.movieId === movie.id),
  );

  const deckMovies = state.deck.flatMap(({ movieId }) => {
    const movie = DEMO_MOVIES.find((item) => item.id === movieId);

    return movie ? [movie] : [];
  });

  const currentMovie =
    deckMovies.find((movie) => movie.id === activeMovieId) ?? deckMovies[0];

  const currentIndex = currentMovie
    ? deckMovies.findIndex((movie) => movie.id === currentMovie.id)
    : -1;

  const currentEntry = currentMovie
    ? readBallotEntry(state, currentMovie.id)
    : null;

  function resetDemo() {
    dispatch({ type: "reset" });
    setView("deck");
    setNominee("");
    setActiveMovieId("");
  }

  const views: { id: DemoView; label: string }[] = [
    { id: "deck", label: "01 · Shape the deck" },
    { id: "ballot", label: "02 · Your ballot" },
    { id: "outcomes", label: "03 · Sample outcomes" },
  ];

  return (
    <div className="arena-demo">
      <div className="arena-topbar">
        <div>
          <span className="arena-demo-badge">
            Interactive preview · simulated group
          </span>
          <p>{DEMO_MEMBER_COUNT} eligible members · no account required</p>
        </div>

        <button type="button" className="arena-button" onClick={resetDemo}>
          Reset preview
        </button>
      </div>

      <nav className="arena-view-switcher" aria-label="Cinema Arena preview views">
        {views.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={view === item.id}
            disabled={item.id === "ballot" && nominating}
            onClick={() => setView(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="arena-session-strip">
        <span>
          {nominating
            ? "Nominations open"
            : state.phase === "locked"
              ? "Practice ballot locked"
              : "Sample deck frozen"}
        </span>
        <span>Example deadline · paused at 04:30 remaining</span>
      </div>

      <div ref={panelRef} className="arena-panel" tabIndex={-1}>
        {view === "deck" && (
          <>
            <div className="arena-panel-heading">
              <div>
                <p className="arena-kicker">Nominations + AI Fusion</p>
                <h3>A shortlist shaped by the group.</h3>
              </div>
              <span className="arena-count">{state.deck.length} movies</span>
            </div>

            <div className="arena-nomination-controls">
              <label className="arena-field">
                <span>Nominate a sample movie</span>
                <select
                  value={nominee}
                  disabled={!nominating}
                  onChange={(event) => setNominee(event.target.value)}
                >
                  <option value="">
                    {availableMovies.length
                      ? "Choose a movie"
                      : "No more sample movies"}
                  </option>
                  {availableMovies.map((movie) => (
                    <option key={movie.id} value={movie.id}>
                      {movie.title}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="arena-button"
                disabled={!nominating || !nominee}
                onClick={() => {
                  dispatch({
                    type: "nominate",
                    movieId: nominee,
                  });
                  setNominee("");
                }}
              >
                Nominate
              </button>

              <button
                type="button"
                className="arena-button"
                disabled={!nominating || availableMovies.length === 0}
                onClick={() => {
                  dispatch({ type: "fusion" });
                  setNominee("");
                }}
              >
                Add sample AI Fusion suggestions
              </button>
            </div>

            <p className="arena-help">
              Suggestions are curated sample data. The preview does not call an
              AI service.
            </p>

            <div className="arena-deck-grid">
              {state.deck.map((nomination) => {
                const movie = DEMO_MOVIES.find(
                  (item) => item.id === nomination.movieId,
                );

                if (!movie) return null;

                return (
                  <article key={movie.id} className="arena-movie-card">
                    <DemoArtwork movie={movie} />
                    <div className="arena-movie-card-copy">
                      <p className="arena-kicker">
                        {nomination.source === "member"
                          ? "Member nomination"
                          : "AI Fusion · sample"}
                      </p>
                      <h4>{movie.title}</h4>

                      {nominating && (
                        <button
                          type="button"
                          className="arena-text-button"
                          disabled={pendingBan}
                          onClick={() =>
                            dispatch({
                              type: "request-ban",
                              movieId: movie.id,
                            })
                          }
                        >
                          Request Ban
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {state.deck.length === 0 && (
              <p className="arena-callout">
                The sample deck is empty. Add an available nomination or reset
                the preview.
              </p>
            )}

            {pendingBan && state.ban && (
              <div className="arena-callout">
                <strong>Ban request: {movieTitle(state.ban.movieId)}</strong>
                <p>
                  A strict majority requires {DEMO_BAN_THRESHOLD} of{" "}
                  {DEMO_MEMBER_COUNT} approvals. For this example, the other
                  three members contribute {DEMO_PEER_BAN_APPROVALS} approvals.
                </p>
                <div className="arena-button-row">
                  <button
                    type="button"
                    className="arena-button"
                    onClick={() =>
                      dispatch({
                        type: "resolve-ban",
                        approve: true,
                      })
                    }
                  >
                    Approve ban
                  </button>
                  <button
                    type="button"
                    className="arena-button"
                    onClick={() =>
                      dispatch({
                        type: "resolve-ban",
                        approve: false,
                      })
                    }
                  >
                    Reject ban
                  </button>
                </div>
              </div>
            )}

            {nominating ? (
              <div className="arena-action-footer">
                <p className="arena-help">
                  Resolve open ban requests before freezing the deck.
                </p>
                <button
                  type="button"
                  className="arena-button is-primary"
                  disabled={state.deck.length === 0 || pendingBan}
                  onClick={() => {
                    dispatch({ type: "freeze" });
                    setView("ballot");
                  }}
                >
                  Freeze deck and try voting
                </button>
              </div>
            ) : (
              <p className="arena-callout">
                This deck is frozen for the practice round. Reset the preview to
                change nominations.
              </p>
            )}
          </>
        )}

        {view === "ballot" && (
          <>
            <div className="arena-panel-heading">
              <div>
                <p className="arena-kicker">Private voting</p>
                <h3>Your choice, without group pressure.</h3>
              </div>
              <span className="arena-count">Priority Picks {priorities}/2</span>
            </div>

            <label className="arena-progress">
              <span>
                {answered} of {state.deck.length} movies answered
              </span>
              <progress value={answered} max={Math.max(1, state.deck.length)} />
            </label>

            {state.phase === "voting" && currentMovie && currentEntry && (
              <>
                <label className="arena-field">
                  <span>Movie in your frozen deck</span>
                  <select
                    value={currentMovie.id}
                    onChange={(event) => setActiveMovieId(event.target.value)}
                  >
                    {deckMovies.map((movie) => (
                      <option key={movie.id} value={movie.id}>
                        {movie.title}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="arena-ballot-layout">
                  <div>
                    <DemoArtwork movie={currentMovie} />
                    <h4 className="arena-ballot-title">{currentMovie.title}</h4>
                  </div>

                  <div className="arena-ballot-controls">
                    <fieldset className="arena-votes">
                      <legend>Your Cinema Arena vote</legend>

                      {VOTE_OPTIONS.map((option) => (
                        <label
                          key={option.value}
                          data-vote={option.value}
                          className={`arena-vote-label ${
                            currentEntry.vote === option.value
                              ? "is-selected"
                              : ""
                          }`}
                        >
                          <input
                            type="radio"
                            name={`arena-vote-${currentMovie.id}`}
                            value={option.value}
                            checked={currentEntry.vote === option.value}
                            onChange={() =>
                              dispatch({
                                type: "set-vote",
                                movieId: currentMovie.id,
                                vote: option.value,
                              })
                            }
                          />
                          <span>
                            <strong>{option.value}</strong>
                            <small>{option.description}</small>
                          </span>
                        </label>
                      ))}
                    </fieldset>

                    <label className="arena-priority">
                      <input
                        type="checkbox"
                        checked={currentEntry.priority}
                        disabled={
                          currentEntry.vote !== "YES" ||
                          (!currentEntry.priority && priorities >= 2)
                        }
                        onChange={() =>
                          dispatch({
                            type: "toggle-priority",
                            movieId: currentMovie.id,
                          })
                        }
                      />
                      Mark as a Priority Pick
                    </label>

                    <p className="arena-help">
                      YES votes only. Up to two across the entire deck. Changing
                      a YES vote removes its Priority Pick.
                    </p>

                    <label className="arena-field">
                      <span>Reason · optional</span>
                      <textarea
                        rows={3}
                        value={currentEntry.reason}
                        onChange={(event) =>
                          dispatch({
                            type: "set-reason",
                            movieId: currentMovie.id,
                            reason: event.target.value,
                          })
                        }
                      />
                    </label>
                  </div>
                </div>

                <div className="arena-button-row">
                  <button
                    type="button"
                    className="arena-button"
                    disabled={currentIndex <= 0}
                    onClick={() => {
                      const previous = deckMovies[currentIndex - 1];

                      if (previous) {
                        setActiveMovieId(previous.id);
                      }
                    }}
                  >
                    Previous movie
                  </button>
                  <button
                    type="button"
                    className="arena-button"
                    disabled={currentIndex >= deckMovies.length - 1}
                    onClick={() => {
                      const next = deckMovies[currentIndex + 1];

                      if (next) {
                        setActiveMovieId(next.id);
                      }
                    }}
                  >
                    Next movie
                  </button>
                </div>

                <p className="arena-help">
                  This exercise demonstrates complete ballots. Answer every
                  movie to try Vote Lock; production handling of unanswered
                  movies is not modeled.
                </p>

                <button
                  type="button"
                  className="arena-button is-primary"
                  disabled={!complete}
                  onClick={() => dispatch({ type: "review" })}
                >
                  Review before Vote Lock
                </button>
              </>
            )}

            {(state.phase === "review" || state.phase === "locked") && (
              <>
                <div className="arena-ballot-summary">
                  {state.deck.map(({ movieId }) => {
                    const entry = readBallotEntry(state, movieId);

                    return (
                      <article key={movieId}>
                        <div>
                          <h4>{movieTitle(movieId)}</h4>
                          <p>
                            {entry.vote ?? "Unanswered"}
                            {entry.priority ? " · Priority Pick" : ""}
                          </p>
                        </div>
                        {entry.reason && (
                          <p className="arena-reason">{entry.reason}</p>
                        )}
                      </article>
                    );
                  })}
                </div>

                {state.phase === "review" ? (
                  <>
                    <p className="arena-help">
                      Confirming demonstrates a simulated acknowledgement
                      followed by a locked ballot. No backend submission occurs.
                    </p>
                    <div className="arena-button-row">
                      <button
                        type="button"
                        className="arena-button"
                        onClick={() => dispatch({ type: "edit" })}
                      >
                        Return to editing
                      </button>
                      <button
                        type="button"
                        className="arena-button is-primary"
                        onClick={() => dispatch({ type: "lock" })}
                      >
                        Confirm Vote Lock · demo
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="arena-callout">
                    <strong>Demo ballot locked</strong>
                    <p>
                      Your choices are read-only for this practice round. Other
                      members’ individual votes remain private.
                    </p>
                    <button
                      type="button"
                      className="arena-button"
                      onClick={() => setView("outcomes")}
                    >
                      Explore scripted outcomes
                    </button>
                  </div>
                )}
              </>
            )}

            <p className="arena-help">
              Cinema Arena voting is separate from personal Like, Dislike, Wishlist and
              Watched actions.
            </p>
          </>
        )}

        {view === "outcomes" && <OutcomeExplorer />}
      </div>

      <p
        className="arena-notice"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {state.notice}
      </p>
    </div>
  );
}
