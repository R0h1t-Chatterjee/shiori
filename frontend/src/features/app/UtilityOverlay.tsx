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
  kind: "profile" | "notifications" | "concierge";
  onDismiss: () => void;
}) {
  const { preview, userId, profile, preferences, preferenceError } =
      useAppContext(),
    navigate = useNavigate();
  const [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    controller = useRef<AbortController | null>(null);
  const genres = useCatalogResource<CatalogGenre[]>(
    `aura-profile-genres-${kind}`,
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
      wide={kind === "profile"}
      onDismiss={onDismiss}
    >
      {kind === "notifications" ? (
        <div className="aura-utility-empty">
          <AppIcon name="notifications" />
          <h3>A little quiet, for now.</h3>
          <p>
            No notification service is connected. Room invitations, reminders
            and activity will appear here when supported.
          </p>
        </div>
      ) : kind === "concierge" ? (
        <div className="aura-utility-empty">
          <AppIcon name="concierge" />
          <h3>A guide to your cinema.</h3>
          <p>
            The Concierge interface is ready for an approved AI service. No AI
            provider is connected and no generated answers are simulated.
          </p>
          <label htmlFor="concierge-pending">Ask SHIORI</label>
          <input
            id="concierge-pending"
            disabled
            placeholder="AI integration pending"
          />
          <button type="button" className="aura-primary-button" disabled>
            Concierge unavailable
          </button>
        </div>
      ) : (
        <>
          <div className="aura-profile-identity">
            <span className="aura-profile-avatar" aria-hidden="true">
              <AppIcon name="profile" />
            </span>
            <div>
              <h3>
                {profile?.displayName ||
                  (preview ? "Development preview" : "SHIORI member")}
              </h3>
              {profile?.email && <p>{profile.email}</p>}
              {!preview && userId && (
                <p className="aura-small">Member ID: {userId}</p>
              )}
            </div>
          </div>
          {preview && (
            <p className="aura-small">
              This isolated preview is not an authenticated account. It reads
              only your non-sensitive Cinema DNA preview draft.
            </p>
          )}
          <h3>Your Cinema DNA</h3>
          {preferences ? (
            <>
              <p>
                {preferences.genreIds.length} genres ·{" "}
                {preferences.languageCodes.length} languages ·{" "}
                {preferences.moodIds.length} moods
              </p>
              <p className="aura-small">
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
              <p className="aura-small">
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
              className="aura-text-link"
              to="/dev/onboarding"
              onClick={onDismiss}
            >
              Edit preview Cinema DNA ↗
            </Link>
          ) : (
            <p className="aura-small">
              Editing completed account preferences needs an approved
              account-settings contract. Your existing onboarding completion
              guard is preserved.
            </p>
          )}
          <PasskeyManagementSection userId={userId} preview={preview} />
          <div className="aura-profile-actions">
            <button
              type="button"
              className="aura-subtle-button"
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
                        "Sign out was not confirmed by the server. Please retry.",
                      );
                  })
                  .finally(() => {
                    if (!c.signal.aborted) setPending(false);
                  });
              }}
            >
              {pending ? "Confirming sign out…" : "Sign out"}
            </button>
          </div>
          <p role="status" className="aura-small">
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
