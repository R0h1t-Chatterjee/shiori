export const appNavigation = [
  { id: "home", label: "Home", name: "Home", icon: "home" },
  { id: "discover", label: "Discover", name: "Discover", icon: "discover" },
  { id: "arena", label: "Cinema Arena", name: "Cinema Arena", icon: "arena" },
  { id: "social", label: "Social", name: "Social", icon: "social" },
  { id: "planner", label: "Planner", name: "Planner", icon: "planner" },
  { id: "library", label: "Library", name: "Library", icon: "library" },
] as const;
export function selectedNavigation(path: string) {
  return Math.max(
    0,
    appNavigation.findIndex((item) =>
      new RegExp(`/(?:app|dev/app)/${item.id}(?:/|$)`).test(path),
    ),
  );
}
export function appPath(preview: boolean, module: string) {
  return `${import.meta.env.DEV && preview ? "/dev/app" : "/app"}/${module}`;
}
