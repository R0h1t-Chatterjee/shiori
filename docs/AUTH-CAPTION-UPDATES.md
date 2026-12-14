# frontend updates Revision 03 · authentication motion and poster gallery captions

**Source corrections implemented; final visual acceptance UNVERIFIED.** Evidence: 2026-12-11 IST. This is a focused correction to [R02](POSTER-GALLERY-NAVIGATION.md), not a new landing/authentication audit.

## Observed defects and root causes

Both owner annotations were located as PNG equivalents of Screenshot_20261211_002812 and Screenshot_20261211_002507 and viewed before code changes. They show a tall sign-in form with expanded phone-region controls and a focused caption with both native scrollbars. These are owner captures, not new before/after captures taken by this revision.

| Surface | Source-confirmed cause | Correction |
|---|---|---|
| authentication | There was already one dialog overflow owner, not multiple nested form scrollers. Header margins, 16px group gaps, separate hint/region rows, country-search controls and secondary actions accumulated height. Expanded region content added more height during email sign-in. | Content-driven dialog remains bounded by dynamic/visual viewport; compact 10px group gaps, smaller header/footer spacing, an inline helper/disclosure row and an inline country-search affordance reduce ordinary height. Existing 46–48px inputs/actions remain. |
| authentication constraints | Dialog max-height uses visual viewport minus32px desktop/minus16px small-screen margin. No fixed form/card height existed after R01. QR art retains its intentional square/228px geometry; close/inputs/actions keep intentional minimum target sizes. | Dialog remains the only scrolling owner. No scrollbar is hidden, no new inner max-height/overflow is imposed, and close stays sticky. QR authority and native select popup behavior are unchanged. |
| Error/focus | Invalid wrapper border and amber input focus could compete visually. | A focused keyboard input gives the wrapper the same amber border as its thin focus indicator; error text and aria-invalid remain. No glow/shake. |
| poster gallery | Caption overflow:auto plus a62% cap forced synopsis scrolling. Flex title/year minimum sizing and an absolute backing extending14px beyond the caption could contribute horizontal scrollable overflow. An inline caret consumed text width. | Remove normal caption scroll/cap, keep backing inside its box, use minmax(0,1fr)/auto title-year grid and explicit anywhere wrapping/min-width0. Caret is absolute and cannot widen a line. |

No fresh browser dimensions were obtained. Therefore desktop fit, zero horizontal overflow and virtual-keyboard behavior are not marked visually resolved merely because their suspected source causes changed.

## authentication interaction and motion

| Interaction | Implemented baseline |
|---|---|
| Modal entrance / exit |280ms opacity +8px vertical/.98 scale deceleration;180ms fade/.985 scale dismissal, matched by navigation timer |
| Mode/QR switch |120ms directional exit +120ms entrance; disappearing content remains inert, submissions remain gated, focus uses existing close/heading handoff |
| Adaptive size |300ms outer-card WAAPI height transition using prior natural height; content ResizeObserver and coalesced RAF, no per-character/frame measurement. Width transition300ms. No fill/inline height persists after completion; no clipping wrapper. Unsupported WAAPI uses natural sizing. |
| Field groups |180ms initial reveal,35ms stagger capped at140ms; stable mounted groups do not restart on ordinary typing |
| Disclosure/error |160ms fade and2px movement; platform-native country popup itself remains OS-controlled and is not claimed animated |
| Buttons |Color/border feedback160ms, brief .98 active compression100ms; no hover translation/magnification |
| Reduced motion |Existing runtime media hook feeds dialog transitions and AuthGlass cleanup; active sizing observer/RAF/animation is disposed before reduced-mode observation. CSS removes nonessential animations/transitions. |

Phone context starts collapsed for empty/email identifiers and opens for leading numeric/+/local-parenthesis input. Manual native disclosure remains available for any identifier; Escape closes and restores summary focus. Country and non-sensitive form drafts remain owned by AuthDialog. International parsing, India default, E.164 normalization, required fields and all existing validation/session/QR/admin boundaries are unchanged. Secrets retain existing reset-on-mode behavior; no password persistence is introduced.

Country selection stays a native select with a labelled optional filter, keeping keyboard and platform collision handling. The filter gets the160ms reveal; it does not become a clipped custom popup. Tall validation/signup/zoom/keyboard states may intentionally scroll in the dialog. No overflow:hidden, hidden WebKit scrollbar or scrollbar-width:none is used to disguise auth overflow.

References inspected as public documentation: [Ruixen Auth Dialog](https://news.21st.dev/@ruixen.ui/components/auth-dialog), [Aceternity Animated Modal](https://ui.aceternity.com/components/animated-modal), [React Bits Fade Content](https://reactbits.dev/animations/fade-content), [Animated Content](https://reactbits.dev/animations/animated-content). Public descriptions/source excerpts informed cohesive switching, fade/translation and stagger. Interactive rendered comparisons were unavailable. No source, GSAP/Motion/shadcn/Tailwind ecosystem or new dependency was imported; timings follow the approved R03 baseline, not a claimed exact reference match.

## poster gallery caption behavior

Normal caption is natural-height and non-scrolling. Title wraps into up to two initial lines, synopsis up to five. Full title/synopsis mirrors use the actual font/width to detect whether Read more is needed, rather than a character-count heuristic. The mirrors are non-interactive/hidden from assistive technology and are removed on close/unmount. Full stable accessible title/year/description remain separate from animated visual characters.

The original60/45/22ms title/year/synopsis timing,0–20ms jitter,180ms segment pause and800ms caret baseline remain. ResizeObserver notices actual wrapped-line size changes; a160ms height animation expands the description box by line, without measuring every character or moving/recentering the artwork card. Layout offsetHeight avoids treating perspective/tilt as text size.

Read more intentionally completes the current metadata reveal and exposes the full title/synopsis in the same cinematic card. Show less restores the short presentation. Only the expanded caption receives an intentional bounded vertical scroll region (card height minus68px), preserving space for the original close control. The button and caption support keyboard access, aria-expanded/controls, and Escape/return remain on the existing focus controller. The text mirror has no scrollbars of its own. Exceptionally constrained expanded states may still show one native scrollbar, by design.

Independent review reproduced an early Read more race: the old shared timer clearing cancelled focus readiness and disabled tilt. Dedicated typing timers plus a completed-caption flag now allow the original focus callback/tilt to finish without restarting text. A persisted integration regression covers early expansion, rotation, complete metadata, reopening and suspension cleanup. The review also rejected a title-length heuristic; actual measured full-title overflow now controls access.

Original gallery curvature, pooling, spotlight, drag, inertia, hold zoom, focus flight/return timings and landing navigation physics/shader are untouched. Focus-only caption timers/observers/animations/listeners are disposed on close, suspension, reduced-motion replacement or destroy.

## Validation and performance

| Check | Actual result |
|---|---|
| Frontend typecheck / production build |PASS |
| Frontend tests |207 PASS / 0 fail / 7,303 assertions across 18 files. New geometry, disclosure, resize/coalescing/cancellation, actual runtime motion-hook, long-title/synopsis, cleanup and early-flight regressions complement the earlier suite. |
| Independent read-only review |Two concrete lifecycle/access findings corrected and re-probed. Final focused tests confirm early expansion and sizing cleanup; no remaining concrete source defect found in that scope. Not browser acceptance. |
| Preservation |177-path non-secret pre-edit fingerprint baseline: only7 scoped existing source files and2 existing regression files changed; no baseline files missing. New files listed below. Auth services/types/validation/QR source, landing navigation, gallery physics, member app, Movie Preferences, backend and dependency files match. |
| Production JS |R02: 717.44 kB raw / 218.76 gzip. R03: 721.05 raw / 219.97 gzip, 16 chunks; +3.61 raw / +1.21 gzip (about 0.5%). PublicShell 272.08→275.69 raw, 78.01→79.22 gzip. No >500 kB warning. These are summed rounded Vite artifact sizes, not network or GPU measurements. |
| Documentation |docs:check PASS: 31 documents, 470 local links, 142 inventoried sources, 8 SVGs. docs:test PASS: 9 tests / 17 assertions. git diff --check PASS. Validator unchanged. |

New caption work is scoped to an open focused card: two full-text mirrors, one observer and a coalesced measurement frame, plus short line animations. Auth observes natural content, not its animated parent, avoiding a resize-feedback loop. No graphics/dependency added. Actual compositor cost, frame timing and constrained-device smoothness remain UNVERIFIED.

Root documentation validation and diff results are recorded in [Acceptance](ACCEPTANCE.md#frontend-update-r03-authentication-motion-and-poster-gallery-captions). Existing tests/validator are retained; the old 140ms dismissal assertion was strengthened to check still-open at 179ms and dismissed at 180ms for the approved new timing.

## Browser evidence and reproduction protocol

Interceptor preflight exits2: executable not found. The explicitly permitted existing alternative CUA reports “The browser access host is unavailable”, with no browser/app inventory. No additional automation/runtime was installed. No new screenshots, rendered scroll measurements, frame recordings or browser acceptance are claimed.

All six widths remain UNVERIFIED:1920×1080,1440×900,1280×720,768×1024,390×844,320×568. Independent final visual acceptance remains pending; earlier owner approvals do not cover these changed interfaces.

Reproduction protocol for the next available browser session:

1. At `/login`, submit empty fields, enter email, manually open/close region, switch to a phone number and verify selected country/draft preservation. Inspect ordinary email login, expanded region and simultaneous long errors. Repeat at `/register`, `/forgot-password`, `/reset-password`, `/admin/login`, QR and repeated mode switching; verify focus, close/submission reachability, native select clipping and unchanged authority.
2. At `/dev/preview`, use existing auth/QR preview controls for pending/long-error/expired/refresh states without authenticating. Exercise keyboard-only, runtime reduced motion, browser zoom and virtual keyboard where available. Developer controls add deliberate content; use real `/login` for normal-size fit.
3. On `/`, focus real artwork with short/long descriptions and long titles. Typewriter should grow by lines with no normal caption scroller; Read more should reveal complete text, preserve tilt even when used during flight, and Show less/Escape/rapid reopening should clean up and restore focus. Include an isolated non-production long unbroken text fixture when testing wrapping; never label it catalogue data.
4. Record dialog/document/caption `scrollWidth`, `clientWidth`, `scrollHeight`, `clientHeight` and computed overflow per state. Require width equality (allow1px rounding), no routine desktop dialog vertical overflow, and a single intentional owner for oversized/expanded states. Capture pixels before/after at each width; source assertions are insufficient.

## Changed files

- New: [auth.motion.ts](../frontend/src/features/auth/auth.motion.ts), [posterCaption.ts](../frontend/src/features/landing/poster-gallery/posterCaption.ts), [r03-layout-motion.test.tsx](../frontend/tests/r03-layout-motion.test.tsx), this report.
- Updated auth: [AuthDialog](../frontend/src/features/auth/AuthDialog.tsx), [AuthGlass](../frontend/src/features/auth/AuthGlass.tsx), [AuthForm](../frontend/src/features/auth/AuthForm.tsx), [auth.css](../frontend/src/styles/auth.css).
- Updated caption integration: [PosterGallery](../frontend/src/features/landing/poster-gallery/PosterGallery.tsx), [scoped styles](../frontend/src/features/landing/poster-gallery/poster-gallery.css), [engine](../frontend/src/features/landing/poster-gallery/posterEngine.ts).
- Updated tests: [dialog lifecycle](../frontend/tests/development-preview.lifecycle.test.ts), [poster gallery lifecycle](../frontend/tests/poster-gallery.lifecycle.test.ts); no tests removed.
- Owning records: ISA, Changelog, Acceptance, Design System, Architecture, Decisions, Roadmap, repository map and documentation hub. No unrelated source, dependencies, backend/database or Git write.

No API contract, session, production licensing clearance, admin security feature, deployment or final visual acceptance is claimed.
