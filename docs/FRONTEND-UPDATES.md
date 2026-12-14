# PROJECT frontend updates · implementation evidence

Historical R01 handover: [Revision 02 · poster gallery × landing navigation](POSTER-GALLERY-NAVIGATION.md) supersedes only the primary hero and public section-navigation treatment. R01 auth/splash/dither work remains; the helical source below is now a DEV-only recoverable alternative. Do not treat these earlier bundle counts as the current build.

Status: frontend source implemented; browser/visual acceptance **DEFERRED-VERIFY**. The approved 2026-12-10 specification governs this change. Initial clean checkout: owner-created integration branch at 14435fd. No Git write, backend/database change, dependency installation or deployment is part of frontend updates.

## Decisions and visible changes

| Surface | Before → source implementation |
|---|---|
| Intro | Flat full-amber panels → 20% dark tonal mix. No separate bloom layer existed. Same wordmark, 2.8s lifecycle, session playback, focus/motion cancellation and diagonal exit; no added delay. |
| Hero | Glass ribbon only → bounded real-depth helical movie posters with native-scroll motion and stationary copy. Spiral/Glass controls select exactly one renderer. |
| Fallback | New gallery uses static poster composition on mobile/coarse pointer, reduced motion, GPU failure or image failure. Missing catalogue/artwork produces explicit status and branded placeholders, not fabricated live movies. |
| Parallax | Decorative layers translate at most 24px; helical translation/depth uses a continuous scroll pose. No wheel interception or new pointer-following loop. |
| Dither | DEV-only 96-cell amber dissolve, one viewport crossing per mount, under 1.4s total; no canvas, cursor trail or production mount. Reduced motion retains a static separator. |
| Authentication | Reflective shell → dark matte surfaces with static borders and solid actions. Existing required fields, password visibility, validation, recovery, administrator/MFA separation, Google boundary and authoritative QR/session logic retained. |
| Country / QR | Platform-native country popup with optional filtering, keyboard semantics and selected country retained. Sign-in region is an intentional disclosure. QR keeps server challenge/expiry/refresh/approval logic and quiet zone; DEV preview is a plain DEMO, not a fake credential. |

### Overflow resolution

Source identified measured inner height, animated/transformed optical bounds and multiple large stacked sections inside a scroll-constrained dialog. V3 removes the measured-height viewport and all form tilt/optics. Natural content determines height; one native dialog scroll area is bounded by dynamic viewport and VisualViewport height/offset. Registration name/email and password pairs use desktop columns, collapsing when constrained. The sign-in country helper is collapsed until requested. Long errors wrap; close remains sticky; body locking and trapped/restored focus remain. No scrollbar is hidden. Actual desktop overflow, zoom and mobile-keyboard behavior have not been reproduced or verified in a real browser because the required verifier is unavailable.

### Architecture and preservation

[PublicShell](../frontend/src/pages/public/PublicShell.tsx) is lazy and keeps the landing mounted across auth routes; member app/onboarding do not statically import landing graphics. [SpiralGallery](../frontend/src/features/landing/SpiralGallery.tsx) reuses the catalogue resource hook, existing adapter and artwork sampler. [SpiralCanvas](../frontend/src/features/landing/SpiralCanvas.tsx) uses refs, shared geometries/materials, at most 14 unique poster textures, maximum 512px texture edge and DPR 1–1.25. It demand-renders while scrolling/settling and stops when inactive. Images have bounded waits; failure/context loss selects static fallback; frames, observers, listeners and GPU resources are cleaned up.

Authentication service/types/validation, production QR authority, catalogue/proxy, Movie Preferences, member app, lower landing sections and Arena demonstration remain unchanged in behavior and outside redesign scope. QR source changes are confined to its isolated preview controls. Backend source/configuration/dependencies are untouched. The owner had already restored backend source in this integration checkout; the map now records its local paths while preserving older pinned evidence.

## Reference ledger

Inspected public page descriptions/documentation only; **no visual browser comparison or component source/licence clearance is claimed**. Everything new is independently implemented using existing dependencies. No paid/restricted source, compiled reference bundle, remote embed or artwork is copied.

| Reference | Inspection / disposition |
|---|---|
| [21st creator preview](https://preview.21st.dev/@luv-jeri) | Tool could not access this page; no inspection claimed. |
| [Circular Gallery](https://reactbits.dev/components/circular-gallery), [Infinite Gallery](https://pro.reactbits.dev/docs/components/infinite-gallery) | Public catalogue/docs descriptions inspected; independent helix, no paid source adopted. |
| [Spiral playground](https://ccrch.com/playground/spiral-gallery/) | Public playground listing inspected; no implementation or exact motion match claimed. |
| [Hero Parallax](https://ui.aceternity.com/components/hero-parallax), [Parallax Hero Images](https://ui.aceternity.com/components/parallax-hero-images), [3D Card](https://ui.aceternity.com/components/3d-card-effect) | Public documentation inspected; selective depth principles, no dependency/source adoption or blanket card tilt. |
| [Dither Explosion](https://louisstudios.dev/c/dither-explosion), [React Bits animations](https://reactbits.dev/c/animations) | Public descriptions inspected; independent bounded amber experiment, no persistent trail or copied effect. |
| [Unicorn effects](https://www.unicorn.studio/docs/effects/), [performance](https://www.unicorn.studio/docs/performance/) | Public GPU/effect guidance inspected; no embed/runtime adopted. |
| [21st](https://21st.dev/), [Auth Dialog](https://news.21st.dev/@ruixen.ui/components/auth-dialog), [Signup Form](https://ui.aceternity.com/components/signup-form) | Public catalogue/layout documentation inspected; independently authored matte presentation, no shadcn/Tailwind migration. |
| [QR reference](https://news.21st.dev/@dhxwhy/components/qr-code-scan-login) | Tool could not access page. Existing QR boundary preserved; provenance remains unresolved. |

## Automated and transport evidence

- Frontend commands: `bun run typecheck`, `bun run test`, `bun run build`.

- Latest suite: **172 tests / 6,062 assertions / zero failures**, across 13 files. New helper tests cover bounded/deduplicated catalogue selection, continuous real-depth poses, deterministic dither, retained phone/email/password/terms rules and static semantics. Current-source hook/handler tests cover stable glass observer mounting, same-route preview reopen, QR password fallback and interrupted-transition cleanup. These are not browser tests.

- Live existing development proxy: popular request returned **200**, 20 results and poster paths. No credential was read or printed. This proves transport, not poster paint, image rights or browser motion.

- Independent read-only review found four lifecycle regressions (glass observer mount, preview reopen, controlled QR fallback, canvas readiness after eligibility changes). Corrections are implemented; focused handler tests reproduce the first three interaction classes. A follow-up caught an aria-hidden ancestor around the fallback Retry button; hiding is now scoped to decorative canvas content, with a harness assertion on the stable root. Canvas readiness/resource behavior still needs browser evidence.

- Production artifact inspection excludes DEV route/laboratory/dither controls, preview submission message, proxy prefix and credential variable name. Entry imports are dynamic route boundaries; member app's transitive static import closure excludes landing/Three/R3F.

- Root `bun run docs:check` passes: 29 documents, 411 relative links, 123 important sources and 8 SVG assets. `bun run docs:test` passes: 9 tests / 17 assertions. The validator is unchanged. `git diff --check` passes; focused diffs show backend implementation, manifests/locks, auth service/types/validation, catalogue/proxy, Movie Preferences and member app untouched.

| Production JavaScript | Baseline | frontend updates measured build |
|---|---:|---:|
| Entry chunk | 610.15 kB / 175.53 gzip | 265.31 kB / 84.73 gzip |
| All JS chunks, including lazy alternatives | 1,634.68 kB / 460.54 gzip | 1,639.42 kB / 465.80 gzip |
| Heavy lazy graphics runtime | GlassCanvas 939.66 kB | Shared R3F/Three 930.95 kB, plus SpiralCanvas 3.35 kB or GlassCanvas 9.01 kB |

Totals are sums of Vite-reported rounded kB, not network/session transfer. All-JS change is approximately +0.29% raw / +1.14% gzip; entry raw size is approximately 56.5% lower. The existing >500 kB graphics warning remains. No GPU frame-time, memory, compositor or constrained-device smoothness measurement is available; bounded work is not a measured performance pass.

## Preview and acceptance

Run `bun run dev` from frontend. The development route is `/dev/preview`; it provides original/refined splash replay, spiral/forced static fallback, a replayable DEV dither transition and authentication member/admin/recovery/QR states, pending feedback and long-error layout. Form previews validate without sending authentication requests. Normal public routes retain actual adapter boundaries. Production has no preview route. Existing `/dev/onboarding`, `/dev/app/home` and `/dev/optics` remain.

Existing ignored server-only `TMDB_API_KEY` configuration is reused; no new configuration or credential is needed. Production requires the approved catalogue adapter; unavailable catalogue still permits the landing and its fallbacks. See [setup](SETUP.md#optional-live-movie-catalogue).

**Browser acceptance remains unverified:** 1920×1080, 1440×900, 1280×720, 768×1024, 390×844 and 320×568; keyboard/focus restoration, browser history/CTA entry, zoom, long errors, dropdown popup collision, mobile virtual keyboard, QR expiry/refresh visuals, runtime reduced motion, GPU fallback, scene switching, scroll smoothness and dither quality. Interceptor preflight exits 2: executable absent from PATH. No alternate automation, SSR markup or HTTP probe is presented as visual acceptance.

Licensing/publication remains separate: existing QR/member app reference provenance, TMDB/artwork intended-use terms and project licence remain unresolved. The old glass alternative still references curated local images absent from the earlier committed snapshot; no unlicensed image is restored. New live artwork is not a rights clearance. No production authentication, backend integration, security clearance or production readiness is claimed.

## Changed files

All paths are repository-relative. The [repository map](REPOSITORY-MAP.md) provides clickable source links and responsibilities.

| Change | Paths |
|---|---|
| New gallery/effect source | `frontend/src/features/landing/SpiralGallery.tsx`, `SpiralCanvas.tsx`, `preview.model.ts`, `DissolveEffect.tsx` in that directory |
| New public route source | `frontend/src/pages/public/PublicShell.tsx`, `frontend/src/pages/public/DevelopmentPreview.tsx` |
| New stylesheet/tests | `frontend/src/styles/development-preview.css`, `frontend/tests/development-preview.test.tsx`, `frontend/tests/development-preview.lifecycle.test.ts` |
| Updated routing/landing | `frontend/src/App.tsx`, `frontend/src/pages/public/LandingPage.tsx`, `frontend/src/features/landing/HeroScene.tsx`, `frontend/src/features/landing/IntroLoader.tsx` |
| Updated authentication | `frontend/src/features/auth/AuthDialog.tsx`, `AuthGlass.tsx`, `AuthForm.tsx`, `QrSignIn.tsx` in that directory; QR changes are preview-only |
| Updated styles | `frontend/src/styles/auth.css`, `frontend/src/styles/intro-loader.css` |
| New handover | `docs/FRONTEND-UPDATES.md` |
| Updated knowledge | Root `AGENTS.md`, `ISA.md`, `README.md`, `CHANGELOG.md`; `docs/README.md`, `ARCHITECTURE.md`, `DESIGN-SYSTEM.md`, `API-CONTRACTS.md`, `DECISIONS.md`, `ROADMAP.md`, `ACCEPTANCE.md`, `REPOSITORY-MAP.md`, `SETUP.md` under docs |
| Updated area guides/notices | `frontend/README.md`, `frontend/THIRD_PARTY_NOTICES.md`, `backend/README.md` (documentation only) |

No source file was moved, renamed or deleted. The former AuthGlass optical internals and obsolete auth CSS are replaced within their existing files under the explicit V3 refactor authorization.
