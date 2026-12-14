# Frontend update R02: poster gallery and landing navigation

**Source implementation: implemented. Rendered reference/browser acceptance: UNVERIFIED.**

Evidence collected 2026-12-10 UTC / 2026-12-11 IST. All changes remain in the local working tree for owner review.

The supplied revision specification authorizes this public-landing replacement. Earlier [frontend updates R01 evidence](FRONTEND-UPDATES.md) stays historical; its helical gallery is no longer the production hero. No authentication UI/service, Movie Preferences, member app, backend, database, dependency or Git operation is part of this revision.

## 1. Reference acquisition

| Reference | Evidence |
|---|---|
| Phantom Infinite Gallery, Cue Foundations, cue129 | Owner ZIP located, entries validated and only Usage.txt (7 lines) / Components.txt (704 lines) extracted into a temporary reference directory. Both files read completely. Source is DOM/CSS perspective geometry, not Three.js. |
| Liquid Navbar — Waterline, Guglielmo Giannattasio | No supplied local copy was found. The exact 21st page exposed Usage only and documented API-key-controlled installation. The owner then pasted the full source; exports, CSS, GLSL, physics, layout and interactions were read before adaptation. No access restriction or credential was bypassed. |

Primary source/licence pages: [poster gallery component](https://21st.dev/@aloksivastava1025/components/cue-phantom-infinite-gallery), [official Cue Kit](https://kit.cuedesign.space/components/phantom-infinite-gallery), [landing navigation component](https://21st.dev/@gughigug/components/liquid-glass-navbar). Both exact component listings identify MIT. This is component-specific evidence, not a blanket licence for paid Cue+ content.

## 2. Attribution and redistribution

Original author/source attribution is retained in the adaptations and [third-party record](../frontend/THIRD_PARTY_NOTICES.md). A [MIT permission/attribution notice](../frontend/public/credits/reference-components.txt) ships with public build assets. Neither supplied source contains a separate dated copyright line; none is invented. No project-wide SHIORI licence is selected.

Original ITEMS data, fictional portfolio titles/years/descriptions, reference promotional UI and cdn.21st.dev demo images are absent from SHIORI gallery data. Artwork/metadata come from the existing catalogue boundary. TMDB intended-use/artwork rights and older authentication/member app provenance remain separate publication obligations.

## 3. poster gallery characteristics retained

| Property | Supplied baseline / implementation |
|---|---|
| Cell / spacing | 200px cell, 10px padding, 12px image gap; empty nominal 14.4px caption reserve retains framing while visible tile text is removed |
| Curvature / fading | Horizontal arc .6, maximum 28°, edge scale fade .25; original radius/Z/yaw/opacity formulas |
| Stage / spotlight | 1000px perspective; 340px radial cursor spotlight, original overlay/dimming/vignette structure |
| Parallax | Enabled on fine desktop pointer, strength .1, ease .12; suppressed while pressing/dragging |
| Throw | Enabled; friction .92, velocity scale 1, minimum speed 80, maximum 2500 per axis, matching supplied clamp |
| Hold / zoom | 4px drag threshold, 120ms hold delay, .7 zoom, center-pinned restoration |
| Focus | Approximately 1.5× current cell width with viewport bounds, 1:1.25 aspect, original 550ms movement and 600ms transform easings |
| Tilt / metadata | Scoped 1400px focused perspective; .14 tilt interpolation; real title/year/synopsis typewriter at 60/45/22ms plus original 0–20ms jitter, 180ms segment pause and 800ms caret blink |

The ordinary grid has no visible movie captions; accessible names contain real title/year. The focused view exposes full stable metadata to assistive technology separately from animated characters. Missing images retain their geometry and a branded fallback; missing metadata is not invented.

## 4. Justified fidelity differences

| Difference | Reason / exact scope |
|---|---|
| Hero-relative geometry/layers | The reference's global fixed stage, body perspective and global focus classes would hijack SHIORI. Production effects are scoped to the hero; a lower dark gradient protects existing copy. |
| Viewport pool instead of fixed 400 cells | Nominal 1920×1080 uses 140 cells, expanding toward 216 at .7 zoom. Up to 600 cells cover very large displays; cells enlarge only beyond ordinary desktop geometry to preserve coverage. |
| Keyed ownership and periodic indexing | Original array/remainder behavior can change focused identity or create seams during rebasing. World-cell keys own reusable DOM nodes; Euclidean modulo and whole-catalogue-period rebasing preserve artwork. |
| Finite/time-based motion | Ease factors retain the 60Hz response at other rates. Inertia ends below 1px/s instead of the source's perpetual tiny velocity. Release velocity expires after a stationary pause. |
| Intent / accessibility | Drag, touch vertical scrolling, hold and quick click are distinguished; hold release does not accidentally focus. Native buttons, roving arrows, Escape and focus restoration supplement the pointer reference. Keyboard focus stabilizes parallax. |
| Constrained devices | Coarse/small (≤767px) views remove arc, spotlight and focus tilt while retaining artwork/tap and horizontal exploration with native vertical scrolling. Reduced motion also removes nonessential interpolation, hold zoom, inertia and typewriter motion. |
| Focus width | Desktop retains 1.5×/.45 viewport cap; small/touch views allow up to .8 viewport width, also bounded by available height. Long real synopses scroll inside a labelled keyboard-focusable caption. |
| Image size | Existing TMDB configuration probe confirms w780 backdrops; those replace w1280 for grid/focus reuse. Non-TMDB production adapter URLs are unchanged. No source demo asset is reused. |

These changes are explicit engineering adaptations, not proof of exact visual/perceived-motion parity.

## 5. landing navigation shader and motion

The supplied SDF rounded pill/capsules, smooth-min blending, leading/trailing bodies, separation satellites, waves, cursor meniscus, Fresnel/specular terms and procedural caustics remain. Only blue/iridescent tint vectors become neutral/amber. The dark glass retains .26 translucency, blur/saturation/brightness treatment and original edge/shadow structure with neutral colors. Public typography is Poppins.

Spring coefficients remain **210/72**, damping **25/13**, trailing delay **70ms**, vertical stiffness/damping **280/9**, canvas padding **14px**, maximum DPR **2**, ripple lifetime **2.4s**. Slow frames subdivide the original 60Hz Euler step for stability; width/meniscus interpolation is normalized to the original 60Hz response. Satellite and ripple arrays are bounded to four and six respectively. Synthesized sound and unrelated icon scenes are omitted.

The shader is an actual small WebGL canvas, not a sliding CSS imitation. Compile/link/allocation/context failures activate the supplied-style CSS stretching drop. That fallback preserves movement/selection/readability but cannot reproduce GPU caustics, separate rendered droplets or SVG optical displacement. Context-loss fallback stays active until remount. SVG refraction has unique instance IDs and conservative eligibility; feature detection is not proof of correct paint.

## 6. Navigation and layering

Only the public Home / Features / How It Works treatment changes. Native links target actual `#home`, `#features`, `#how-it-works`. Native anchor activation owns scrolling/history; there is no duplicate JS scrolling or independent click-selected index. Coalesced actual section geometry drives the controlled active index, including direct hash positions. Arrow/Home/End keys move link focus; Enter performs normal activation. Modified links retain native behavior.

The existing SHIORI branding, auth actions, mobile disclosure, headline, product sections, Arena demonstration and footer remain. Mobile disclosure gives focus to its first link and restores the toggle on Escape. Auth route state suspends both graphics without modifying authentication. Native auth dialogs remain in the top layer above gallery and navbar.

## 7. Lifecycle and performance

poster gallery uses cached cell/image references and updates imagery only when identity changes. Ordinary motion updates transforms/opacity; geometry writes occur on size changes. One owned RAF handles motion and focus tilt; timers, observers, capture, listeners and generated nodes are cleaned up. No production body perspective/class is written. Focused metadata is snapshotted, and return uses its originating world-cell identity.

landing navigation owns/deletes shaders, program and buffer, including partial failures; uniform arrays are reused. Viewport visibility, document visibility and auth pause compose. Runtime reduced motion snaps state and stops ambient RAF. Resize work coalesces; StrictMode replay receives fresh physics/GPU ownership. Visible ambient water motion is intentionally retained.

No new dependencies. Production no longer imports legacy GlassCanvas, SpiralCanvas or Three/R3F through the public landing. Legacy visuals remain selectable only in the DEV laboratory; no competing renderer mounts.

## 8. Automated evidence

Fresh frontend commands: `bun run typecheck`, `bun run test`, `bun run build`. Current suite: **200 tests / 7,237 assertions / zero failures** across 17 files, including all earlier tests. New tests cover supplied constants, arc/pool/zoom/rebase, drag/click/cancel/hold/touch, finite inertia, failed images, stable keyboard/focused identity, section selection, springs/separation/recombination/ripple expiry, reduced motion, GL allocation failure/disposal and mounted-source visibility/StrictMode/context-loss lifecycles.

The first aggregate run exposed readonly global-window test-descriptor interference. New harnesses now preserve/restore descriptors; existing tests are unchanged. Independent source review found keyboard cell recycling and missing focus perspective; both were corrected, with a regression for the reported interaction. Follow-up review re-probed both corrections and all four new focused files: 28 tests / 1,175 assertions pass, with no further concrete blocker identified in that scope.

GL and DOM doubles do not prove real shader compilation, native pointer order, browser rendering, refraction or React scheduling. Actual browser/device acceptance is still absent.

## 9. Build comparison

| All production JS chunks (Vite rounded kB) | Before R02 | R02 |
|---|---:|---:|
| Raw / gzip | 1,639.42 / 465.80 | 717.44 / 218.76 |
| Chunk count | 20 | 16 |
| Largest inherited graphics runtime | 930.95 | Removed from production reachability |

Numbers are artifact totals, not per-session network transfer. Total raw JS falls approximately 56.2%, gzip approximately 53.0%. **Initial public-shell chunk grows** 244.35→272.08 kB raw (+27.73 kB) / 67.73→78.01 kB gzip (+10.28 kB); this is the cost of the new DOM/shader implementation, offset by eliminating the large legacy graphics runtime from production. Entry chunk is 265.15 kB. No >500 kB warning remains in this measured build. No real GPU/frame-time, compositor, screen-refresh or device-memory pass is claimed. Development baseline mode intentionally retains the original 400-cell workload.

Compiled JS contains no DEV route/baseline, cdn.21st.dev demo URL, proxy prefix, credential variable name, audio synthesizer, SpiralCanvas or GlassCanvas. member app's static import closure excludes public graphics. The built attribution notice matches its source. Fresh live catalogue transport returns 200 with 20 backdrops and 20 descriptions; this is not an image-rendering or rights-clearance result.

Root checks pass: `bun run docs:check` (30 documents / 447 local links / 139 important sources / 8 SVGs), `bun run docs:test` (9 tests / 17 assertions), and `git diff --check`. Validator and existing tests are unchanged.

## 10. Development comparison

`/dev/preview` compares SHIORI poster gallery, the supplied poster gallery baseline and recoverable legacy Spiral/Glass, one at a time. The baseline runs inside a separate local iframe document at `/dev/preview/poster-reference`, with real catalogue data and cleanup fixes; it preserves original visual/motion code and its original interaction limitations. The iframe unmounts offscreen/hidden or while auth is open, so its state resets on resumption.

landing navigation controls compare original shader material against SHIORI material and force CSS fallback. Both use supplied physics with lifecycle hardening and SHIORI's three labels; this is not an untouched five-item original demo. The comparison selection controls are buttons with no fake destinations; native section navigation is checked on the full landing. Existing splash/dither/authentication previews remain. All comparison routes, baseline code, old demo colors and controls must be absent from production artifacts.

## 11. Browser evidence and acceptance checklist

**No screenshots or frame-timing captures.** Required Interceptor preflight exits 2 because the executable is absent. No alternate browser automation is substituted. Chromium and other engines are unverified at **1920×1080, 1440×900, 1280×720, 768×1024, 390×844, 320×568**.

Outstanding actual-browser checks: initial composition/cropping/spacing; curvature and edge fade; spotlight/parallax; multidirectional drag, inertia and hold restoration; focus movement/tilt/return and typewriter; keyboard/Escape/restoration; mobile native scroll and zoom; link/hash/history/scroll synchronization; neighboring section effects and ripples; refraction/CSS fallback; authentication layering/suspension; reduced motion; horizontal overflow; real frame timings and context loss. No exact reference fidelity or production readiness is claimed.

## 12. Files and preservation

Current source groups: `frontend/src/features/landing/poster-gallery/` (component, scoped CSS, controller, physics and artwork mapper), `frontend/src/features/landing/navigation/` (component, CSS, physics, shader, graphics lifecycle and section hook), `frontend/src/pages/public/PosterGalleryReference.tsx`, and the `poster-gallery*` / `navigation.*` tests. The descriptive paths came from the later naming cleanup. Attribution remains in the public reference-component notice.

The R02 implementation updated the public router, page shell, landing page, development preview, public navigation and related styles. Later naming changes renamed and moved several source files; the current locations are listed in [the repository map](REPOSITORY-MAP.md). The naming cleanup did not change the reference behavior.

The 176-path non-secret pre-revision fingerprint baseline distinguishes these changes from already-dirty frontend updates work. A fresh comparison reports no missing baseline files and no protected changes: authentication UI/types/services/validation/QR, Movie Preferences, member app, backend implementation and dependency files match. Only the listed public source and owning documentation changed. Git writes, deployments, database work and admin security are not performed.
