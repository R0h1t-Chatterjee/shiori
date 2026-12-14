import { createContext, useContext } from "react";
import type { OnboardingPreferences } from "../onboarding/onboarding.types";
import type { MemberProfile } from "./app.services";
export interface AppContextValue {
  preview: boolean;
  userId: string | null;
  profile: MemberProfile | null;
  preferences: OnboardingPreferences | null;
  preferenceError: string;
  openDetails: (id: number) => void;
  openUtility: (
    utility: "search" | "help" | "notifications" | "profile",
  ) => void;
}
export const AppContext = createContext<AppContextValue | null>(null);
export function useAppContext() {
  const value = useContext(AppContext);
  if (!value) throw new Error("Application context is required.");
  return value;
}
