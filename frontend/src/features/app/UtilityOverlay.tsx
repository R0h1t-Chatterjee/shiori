import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import GlassOverlay from "../../components/glass/GlassOverlay";
import AppIcon from "../../components/navigation/AppIcon";
import { useAppContext } from "./AppContext";
import { hasAccountAdapter, logoutMember } from "./app.services";
import { PasskeyManagementSection } from "./PasskeyManagementSection";
import { useCatalogResource } from "../onboarding/onboarding.hooks";
import type { CatalogGenre } from "../../services/movieCatalog/movieCatalog.types";
export default function UtilityOverlay({
  kind,
  onDismiss,
}: {
  kind: "profile" | "notifications" | "help";
  onDismiss: () => void;
}) {
  const { preview, userId, profile, preferences, preferenceError } =
      useAppContext(),
    navigate = useNavigate();
  const [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    controller = useRef<AbortController | null>(null);
  const genres = useCatalogResource<CatalogGenre[]>(
    `member-profile-genres-${kind}`,
    [],
    (catalog, signal) =>
      kind === "profile" ? catalog.genres(signal) : Promise.resolve([]),
  );
  useEffect(() => () => controller.current?.abort(), []);
  return (
    <GlassOverlay
      title={
        kind === "profile"
          ? "Your corner of SHIORI"
          : kind === "notifications"
            ? "Notifications"
            : "AI Concierge"
      }
      onDismiss={onDismiss}
    >
      {kind === "notifications" ? (
        <div className="member-utility-empty">
          <AppIcon name="notifications" />
          <h3>A little quiet, for now.</h3>
          <p>
            No notification service is connected. Room invitations, reminders
            and activity will appear here when supported.
          </p>
        </div>
      ) : kind === "help" ? (
        <div className="member-utility-empty">
          <AppIcon name="help" />
          <h3>Your AI Concierge</h3>
          <p>
            AI Concierge is not connected yet. No service endpoint or response
            is fabricated in this workspace.
          </p>
          <label htmlFor="help-pending">Ask SHIORI</label>
          <input
            id="help-pending"
            disabled
            placeholder="Support service not connected"
          />
          <button type="button" className="member-primary-button" disabled>
            AI Concierge unavailable
          </button>
        </div>
      ) : (
        <>
          <div className="member-profile-identity">
            <span className="member-profile-avatar" aria-hidden="true">
              <AppIcon name="profile" />
            </span>
            <div>
              <h3>
                {profile?.displayName ||
                  (preview ? "Development preview" : "SHIORI member")}
              </h3>
              {profile?.email && <p>{profile.email}</p>}
              {!preview && userId && (
                <p className="member-small">Member ID: {userId}</p>
              )}
            </div>
          </div>
          {preview && (
            <p className="member-small">
              This isolated preview is not an authenticated account. It reads
              only your non-sensitive User Preferences preview draft.
            </p>
          )}
          <h3>Your User Preferences</h3>
          {preferences ? (
            <>
              <p>
                {preferences.genreIds.length} genres ·{" "}
                {preferences.languageCodes.length} languages ·{" "}
                {preferences.moodIds.length} moods
              </p>
              <p className="member-small">
                Genres:{" "}
                {preferences.genreIds
                  .map(
                    (id) =>
                      genres.data.find((genre) => genre.id === id)?.name ||
                      `Genre #${id}`,
                  )
                  .join(", ") || "Open discovery"}
                <br />
                Languages:{" "}
                {preferences.languageCodes.join(", ") || "Open discovery"}
                <br />
                Moods: {preferences.moodIds.join(", ") || "Open discovery"}
                <br />
                Viewing region: {preferences.region} · Runtime:{" "}
                {preferences.runtime}
                <br />
                Company: {preferences.company.join(", ") || "Any"}
                <br />
                Favourites: {preferences.favouriteMovieIds.length} · Preferred
                providers: {preferences.providerIds.length}
              </p>
              <p className="member-small">
                Provider preferences do not guarantee a movie’s availability.
              </p>
            </>
          ) : (
            <p>
              {preferenceError ||
                "Preferences are not available. Home remains open to discovery."}
            </p>
          )}
          {preview ? (
            <Link
              className="member-text-link"
              to="/dev/onboarding"
              onClick={onDismiss}
            >
              Edit preview User Preferences ↗
            </Link>
          ) : (
            <p className="member-small">
              Editing completed account preferences needs an approved
              account-settings contract. Your existing onboarding completion
              guard is preserved.
            </p>
          )}
          <PasskeyManagementSection userId={userId} preview={preview} />
          <div className="member-profile-actions">
            <button type="button" className="member-subtle-button" disabled>
              Account settings · pending
            </button>
            <button
              type="button"
              className="member-subtle-button"
              disabled={preview || !hasAccountAdapter() || pending}
              onClick={() => {
                if (!userId || pending) return;
                const c = new AbortController();
                controller.current = c;
                setPending(true);
                setError("");
                void logoutMember(userId, c.signal)
                  .then(() => {
                    if (!c.signal.aborted)
                      void navigate("/login", { replace: true });
                  })
                  .catch(() => {
                    if (!c.signal.aborted)
                      setError(
                        "Logout was not confirmed by the server. Please retry.",
                      );
                  })
                  .finally(() => {
                    if (!c.signal.aborted) setPending(false);
                  });
              }}
            >
              {pending ? "Logging out…" : "Logout"}
            </button>
          </div>
          <p role="status" className="member-small">
            {error ||
              (!hasAccountAdapter()
                ? "Server-controlled account details and logout are not connected."
                : "")}
          </p>
        </>
      )}
    </GlassOverlay>
  );
}
