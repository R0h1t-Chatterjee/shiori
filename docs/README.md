# SHIORI Project Documentation

Start with [the product](PRODUCT.md), follow [Setup](SETUP.md), then use the [repository map](REPOSITORY-MAP.md) to locate source. The root [README](../README.md) is the product-facing introduction; this hub routes technical knowledge without duplicating it.

## Knowledge owners

| Document | Owns |
|---|---|
| [Product](PRODUCT.md) | Intent, navigation and approved Cinema Arena business rules |
| [Architecture](ARCHITECTURE.md) | Actual application structure and target integration boundaries |
| [Repository map](REPOSITORY-MAP.md) | Source paths, responsibilities and retained/generated classifications |
| [Design system](DESIGN-SYSTEM.md) | Tokens, approved interaction language and presentation rules |
| [API contracts](API-CONTRACTS.md) | Frontend service boundaries; actual versus unagreed server contracts |
| [Setup](SETUP.md) | Shared tooling, installation, local catalogue and access limitations |
| [Naming](NAMING.md) | Approved feature names, navigation labels, terminology and internal-name boundaries |
| [Roadmap](ROADMAP.md) | Milestone sequence and honest implementation/acceptance status |
| [Decisions](DECISIONS.md) | Approved choices, proposals and unresolved decisions |
| [Acceptance](ACCEPTANCE.md) | Scoped evidence and browser/backend/production gaps |
| [Changelog](../CHANGELOG.md) | Concise Unreleased changes, without invented release history |
| [Frontend](../frontend/README.md) / [Backend](../backend/README.md) | Area-specific commands and integration limitations |
| [Contributing](../CONTRIBUTING.md) / [AGENTS](../AGENTS.md) | Team proposals versus agent authorization and maintenance duties |
| [Third-party notices](../frontend/THIRD_PARTY_NOTICES.md) | Known sources, licence evidence and unresolved distribution obligations |

## Milestone handovers and historical context

[Administrator Authentication](ADMIN-SECURITY.md) owns the implemented administrator realm, real HTTP contracts, MFA/provisioning/recovery, threat model and isolated-versus-production evidence.

[frontend updates Revision 03](AUTH-CAPTION-UPDATES.md) records focused auth spacing/motion and caption corrections, source/test evidence and unavailable browser acceptance.

[frontend updates Revision 02](POSTER-GALLERY-NAVIGATION.md) records the supplied Interactive Movie Gallery and Liquid Glass Navigation source, MIT notices, engineering adaptations, preservation checks and outstanding rendered comparison/device evidence.

[frontend updates](FRONTEND-UPDATES.md) records the darker splash, scroll-driven gallery, isolated dissolve experiment and authentication V3 matte refactor, with source/test evidence separated from unavailable browser acceptance.

[User Dashboard implementation](MEMBER-AREA.md) records the original implementation evidence. [Project documentation handover](REPOSITORY-HANDOVER.md) records repository inspection, cleanup, validation and owner-only Git grouping. The earlier academic brief mentioned MySQL; the original scope file was removed, so the requirement remains unresolved and is tracked in [Decisions](DECISIONS.md).

Evidence vocabulary is defined in [Acceptance](ACCEPTANCE.md#status-vocabulary): source-confirmed, approved specification, reported acceptance, proposed and UNVERIFIED are different states. A passing build never closes an unrelated visual or backend requirement.

## Maintenance

Every implementation milestone updates only the documents whose facts changed. Maintain important file additions/moves/removals in the map, responsibilities/flows in Architecture, tokens/interactions in Design System, adapters in API Contracts, decisions/status/evidence in their owners and a concise Changelog entry. Preserve useful historical evidence with its scope.

Run `bun run docs:check` from the root. It checks relative paths, Markdown heading fragments (including collision-safe duplicate headings), owned SVG structure/safety, disclosure balance and coverage of frontend source/dev/tests, backend Java/properties, root TypeScript samples and repository tools. A new unlisted source fails the inventory check. Secret environment files, binary assets, dependency caches and generated output are excluded from traversal.

Run `bun run docs:test` when changing the validator. Its fixtures exercise valid links and deliberate missing paths, missing anchors, traversal, unsafe SVG and unlisted files. Neither command writes files or Git state, fetches URLs, proves external links work, or renders GitHub Markdown. No CI/deployment workflow is installed; optional CI enforcement remains a proposal.
