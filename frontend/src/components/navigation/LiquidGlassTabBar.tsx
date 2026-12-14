import { Link, useLocation, useNavigate } from "react-router";
import OpticalGlass from "../glass/OpticalGlass";
import AppIcon from "./AppIcon";
import {
  appNavigation,
  appPath,
  selectedNavigation,
} from "./navigation.config";
import { useLiquidGlassPhysics } from "./useLiquidGlassPhysics";
import "../../styles/liquid-glass-navigation.css";

export default function LiquidGlassTabBar({
  preview = false,
}: {
  preview?: boolean;
}) {
  const { pathname } = useLocation(),
    navigate = useNavigate(),
    selected = selectedNavigation(pathname);
  const physics = useLiquidGlassPhysics(
    selected,
    appNavigation.length,
    (index) => {
      const item = appNavigation[index];
      if (item) void navigate(appPath(preview, item.id));
    },
  );
  const visuals = appNavigation.map((item) => (
    <span className="liquid-item" key={item.id}>
      <AppIcon name={item.icon} />
      <span>{item.label}</span>
    </span>
  ));
  return (
    <nav
      className="liquid-navigation"
      aria-label="Primary application navigation"
    >
      <OpticalGlass material="clear" refract className="liquid-base">
        <div className="liquid-bar" ref={physics.bar} {...physics.events}>
          <div className="liquid-visuals" ref={physics.base} aria-hidden="true">
            {visuals}
          </div>
          <div className="liquid-lens" ref={physics.lens} aria-hidden="true">
            <span className="liquid-rest" />
            <div className="liquid-accent-layer" ref={physics.accent}>
              {visuals}
            </div>
            <span className="liquid-shell" />
          </div>
          <div className="liquid-links">
            {appNavigation.map((item, index) => (
              <Link
                key={item.id}
                to={appPath(preview, item.id)}
                aria-label={item.name}
                aria-current={selected === index ? "page" : undefined}
                onClick={(e) => {
                  if (
                    !e.defaultPrevented &&
                    !e.metaKey &&
                    !e.ctrlKey &&
                    !e.shiftKey &&
                    !e.altKey
                  )
                    physics.flight(index);
                }}
                onKeyDown={(e) => {
                  const targets =
                    e.currentTarget.parentElement?.querySelectorAll<HTMLAnchorElement>(
                      "a",
                    );
                  let next = index;
                  if (e.key === "ArrowRight") next = (index + 1) % 6;
                  else if (e.key === "ArrowLeft") next = (index + 5) % 6;
                  else if (e.key === "Home") next = 0;
                  else if (e.key === "End") next = 5;
                  else return;
                  e.preventDefault();
                  targets?.[next]?.focus();
                }}
              >
                <span className="member-sr-only">{item.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </OpticalGlass>
    </nav>
  );
}
