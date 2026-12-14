import { Link } from "react-router";
import LiquidGlassTabBar from "./LiquidGlassTabBar";
import AppIcon from "./AppIcon";
import { useAppContext } from "../../features/app/AppContext";
import { appPath } from "./navigation.config";
export default function AppHeader() {
  const { preview, openUtility } = useAppContext();
  return (
    <header className="member-header">
      <Link
        className="member-brand"
        to={appPath(preview, "home")}
        aria-label="SHIORI Home"
      >
        SHIORI <span>栞</span>
      </Link>
      <LiquidGlassTabBar preview={preview} />
      <div className="member-header-actions">
        {(["search", "help", "notifications", "profile"] as const).map(
          (kind) => (
            <button
              type="button"
              key={kind}
              className={`member-icon-button member-action-${kind}`}
              onClick={() => openUtility(kind)}
              aria-label={
                kind === "search"
                  ? "Search"
                  : kind === "help"
                    ? "AI Concierge"
                    : kind === "notifications"
                      ? "Notifications"
                      : "Profile"
              }
              aria-keyshortcuts={
                kind === "search" ? "Control+k Meta+k" : undefined
              }
            >
              <AppIcon name={kind} />
            </button>
          ),
        )}
      </div>
    </header>
  );
}
