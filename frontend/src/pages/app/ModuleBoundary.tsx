import { Link, useParams } from "react-router";
import OpticalGlass from "../../components/glass/OpticalGlass";
import AppIcon from "../../components/navigation/AppIcon";
import {
  appNavigation,
  appPath,
} from "../../components/navigation/navigation.config";
import { useAppContext } from "../../features/app/AppContext";
export default function ModuleBoundary() {
  const { module } = useParams(),
    { preview, openUtility } = useAppContext(),
    item = appNavigation.find((entry) => entry.id === module);
  if (!item || module === "home")
    return (
      <section className="member-module-boundary">
        <h1>That application page isn’t here.</h1>
        <Link to={appPath(preview, "home")}>Return Home</Link>
      </section>
    );
  return (
    <section className="member-module-boundary">
      <OpticalGlass material="smoked">
        <div className="member-module-inner">
          <AppIcon name={item.icon} />
          <p className="member-eyebrow">Your next chapter</p>
          <h1>{item.name}</h1>
          <p>
            {module === "arena"
              ? "A place for human nominations, private ballots and collective movie decisions. Rooms, voting and invitations are not connected yet."
              : module === "planner"
                ? "Make space for your next movie night. Scheduling and reminders are not connected yet."
                : module === "library"
                  ? "Your saved stories will belong here. Account-backed lists and watch history are not connected yet."
                  : module === "social"
                    ? "Your cinema, shared with your people. Friends and social activity are not connected yet."
                    : "A wider world of cinema is ahead. Use global search to explore real catalogue titles while Discover is prepared."}
          </p>
          <div className="member-boundary-actions">
            <Link className="member-primary-button" to={appPath(preview, "home")}>
              Return Home
            </Link>
            {module === "discover" && (
              <button
                type="button"
                className="member-subtle-button"
                onClick={() => openUtility("search")}
              >
                Search movies
              </button>
            )}
          </div>
        </div>
      </OpticalGlass>
    </section>
  );
}
