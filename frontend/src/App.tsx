import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";

const PublicShell = lazy(() => import("./pages/public/PublicShell"));
const ControlRoom = lazy(() => import("./features/auth/sentinel/ControlRoom"));
const EclipsePreview = import.meta.env.DEV
  ? lazy(() => import("./pages/public/EclipsePreview"))
  : null;
const PhantomReference = import.meta.env.DEV
  ? lazy(() => import("./pages/public/PhantomReference"))
  : null;

const OnboardingPage = lazy(() => import("./pages/onboarding/OnboardingPage"));
const AppShell = lazy(() => import("./layouts/AppShell"));
const HomePage = lazy(() => import("./pages/app/HomePage"));
const ModuleBoundary = lazy(() => import("./pages/app/ModuleBoundary"));
const TermsPage = lazy(() => import("./features/auth/TermsPage"));
const OpticalPlayground = import.meta.env.DEV
  ? lazy(() => import("./pages/app/OpticalPlayground"))
  : null;

function NotFound() {
  return (
    <main
      style={{
        minHeight: "100svh",
        display: "grid",
        placeContent: "center",
        padding: 24,
      }}
    >
      <h1>That page isn’t here.</h1>
      <a href="/">Return to SHIORI</a>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<p role="status">Preparing SHIORI…</p>}>
        <Routes>
          <Route path="admin/control-room" element={<ControlRoom />} />
          <Route path="onboarding" element={<OnboardingPage />} />
          {import.meta.env.DEV && (
            <Route path="dev/onboarding" element={<OnboardingPage preview />} />
          )}
          <Route path="app" element={<AppShell />}>
            <Route path="home" element={<HomePage />} />
            <Route path=":module" element={<ModuleBoundary />} />
          </Route>
          {import.meta.env.DEV && (
            <Route path="dev/app" element={<AppShell preview />}>
              <Route path="home" element={<HomePage />} />
              <Route path=":module" element={<ModuleBoundary />} />
            </Route>
          )}
          {import.meta.env.DEV && OpticalPlayground && (
            <Route path="dev/optics" element={<OpticalPlayground />} />
          )}
          {import.meta.env.DEV && EclipsePreview && (
            <Route path="dev/eclipse" element={<EclipsePreview />} />
          )}
          {import.meta.env.DEV && PhantomReference && (
            <Route
              path="dev/eclipse/phantom-reference"
              element={<PhantomReference />}
            />
          )}
          <Route element={<PublicShell />}>
            <Route path="terms" element={<TermsPage />} />
            <Route index element={null} />
            <Route path="login" element={null} />
            <Route path="register" element={null} />
            <Route path="forgot-password" element={null} />
            <Route path="reset-password" element={null} />
            <Route path="admin/login" element={null} />
            <Route path="admin/enroll" element={null} />
            <Route path="admin/recover" element={null} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
