# Contributing to SHIORI 栞

Build collaboratively. Preserve approved experiences. Record evidence honestly.

This native guide replaces a longer handbook while retaining its useful issue, branch, review and security guidance. Repository automation and protection settings are not assumed from that handbook: no workflows are present in the inspected checkout. **New or restated team process recommendations below are proposed until the team approves them.** These examples never authorize an implementation agent to write Git state.

## Set up

Follow [Setup](docs/SETUP.md), then the [frontend](frontend/README.md) or [backend](backend/README.md) guide. Use your own GitHub account and Git identity. Work in the shared repository rather than creating duplicate issues or forks unless the team chooses otherwise.

Read [AGENTS.md](AGENTS.md), the affected specification and [repository map](docs/REPOSITORY-MAP.md). Inspect local changes before starting; preserve another contributor’s dirty/untracked work. Agree overlapping ownership before editing it.

## Ownership and scope

| Area | Review responsibility |
|---|---|
| Frontend | Frontend owner reviews interaction/design changes and preservation of the Landing Page, User Authentication, User Preferences and User Dashboard |
| Backend | Backend owner reviews Java/config/dependency/migration changes; frontend milestones do not authorize them |
| Shared contracts | Frontend/backend owners agree real transport, identity, persistence and error semantics before integration |
| Product rules | Team approval is needed for Arena policies, membership limits and unresolved business decisions |
| Publication | Repository owner reviews credentials, third-party rights, staged scope and all Git writes |

Role descriptions do not assign a named teammate a new responsibility without agreement.

## Issues and progress

For meaningful work, propose an issue with the problem, expected result, scope, non-goals and falsifiable acceptance checks. Link an existing issue rather than duplicating it. Assign an owner and appropriate area labels when the team has configured them.

Suggested labels remain `frontend`, `backend`, `database`, `api`, `ai`, `testing`, `security`, `documentation`, `setup`, `bug`, `enhancement` and simulated `payment`. Do not create labels for people or progress states.

The previous handbook named a **SHIORI — Development** project and Backlog → Todo → In progress → In review → Done. That board, its filters and automatic transitions are **not verified in this local checkout**. If available, use area/assignee/status views over the same issue set and verify automation rather than assuming it ran. Keep incomplete work out of Done.

## Proposed branch and commit conventions

The previous handbook used a stable `main` branch and focused issue branches. Confirm the team’s current branch/protection policy before changing branches. Never switch, synchronize or discard a dirty checkout blindly.

| Branch prefix | Suggested scope |
|---|---|
| `feature/` | New capability |
| `fix/` | Defect correction |
| `docs/` | Documentation |
| `chore/` | Setup or maintenance |
| `refactor/` | Behavior-preserving reorganization |
| `test/` | Verification improvements |

Examples: `feature/12-movie-catalogue`, `fix/21-validation`, `docs/24-repository-guide`. Include an issue number when one exists; do not invent references.

Prefer focused messages such as `feat: add movie details`, `fix: preserve cancelled navigation`, `docs: update repository guide`, `test: cover preference save ordering` or `chore: maintain tooling`. Avoid vague messages such as “final code.”

The repository owner chooses and executes staging, commits, branch operations, synchronization and publication. Agents may use read-only status, history and diff commands only when authorized. No automatic fetch/pull/merge, stash, reset, push, PR creation or deployment is part of repository handover.

## Implementation expectations

- Preserve approved optics, meaningful motion, accessibility, reduced motion and session safeguards. Do not redesign completed milestones as a cleanup side effect.

- Use Bun and existing TypeScript/CSS/service architecture. A major dependency or architectural change needs justification and approval.

- Keep demo/preview adapters isolated. UI validation, timers, client roles and local preferences cannot establish real authentication or authoritative Arena results.

- Agree API and database changes before implementation. No endpoint, credential strategy, threshold or ranking policy is inferred from a mock.

- Coordinate overlapping edits and resolve conflicts with both contributors’ intended behavior intact. Never blindly replace someone else’s work or rewrite shared history.

## Validation before review

Frontend changes require the actual commands in [frontend/package.json](frontend/package.json), run from `frontend/`:

```bash
bun run typecheck
bun run test
bun run build
```

From the root, run `bun run docs:check` and `bun run docs:test` for affected documentation/tooling. Follow [backend verification limits](backend/README.md#verification-and-limits) for Java changes; do not claim tests that do not exist.

Use appropriate browser evidence for visual, focus, motion, touch and viewport claims. Static markup, HTTP 200 responses and a build do not prove those outcomes. Record unavailable checks as UNVERIFIED, with their scope.

## Pull request expectations

Use the [native PR template](.github/PULL_REQUEST_TEMPLATE.md) when the owner creates a PR. Describe the concrete problem and resulting behavior, changed scope, validation, limitations and relevant issue. Link a completed issue with a closing keyword only when the work actually completes it; otherwise use “Related to”. Draft PRs are appropriate for incomplete work, without claiming acceptance.

Proposed review checklist:

- Confirm the implementation matches its approved specification and preserves adjacent features.

- Check readable code, focused dependencies, error paths, cancellation, identity and cleanup behavior.

- Verify commands/evidence, documentation paths, credentials and applicable attribution.

- Ask an appropriate teammate to review; distinguish comments, requested changes and actual approval.

Resolve feedback on the same work item rather than duplicating PRs. Merge only after the team’s required reviews, checks and conflict resolution; the owner chooses the merge strategy. Verify issue/project completion manually when automation is absent. A local implementation handover is not a merged release.

## Maintain living documentation

Update only affected owners in [the documentation hub](docs/README.md): important new/renamed/removed files in the map, responsibilities in Architecture, interactions in Design System, boundaries in API Contracts, decisions in Decisions, status in Roadmap, evidence in Acceptance and a concise Unreleased Changelog entry. Run the link/inventory validator before handover.

Do not rewrite every document for a typo, turn proposals into policy, or close a browser/backend acceptance gap using source inspection. Keep historical academic context explicitly labelled rather than silently treating it as current implementation.

## Credentials, licensing and publication

Keep real environment files ignored; examples contain names and empty placeholders only. Never put secrets in a `VITE_` variable, client bundle, URL, fixture, log, issue or screenshot. Never ask for credentials in chat.

If a credential is found in tracked source/history, report its **location without its value**, stop publication and have the owner rotate it. Do not rewrite history or delete local configuration as an automatic fix. A pattern scan does not prove no secrets exist.

Check [third-party notices](frontend/THIRD_PARTY_NOTICES.md) and outstanding reference/artwork rights before distribution. Do not add a project licence or code-of-conduct policy for the team without approval.
