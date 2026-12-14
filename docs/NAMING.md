# Feature names and terminology

Use the approved names below in current user-facing text and active product documentation. This standard changes wording only; it does not require internal source refactors or claim that unfinished features are implemented.

## Approved replacements

| Former or inconsistent term | Approved current name |
|---|---|
| ECLIPSE | Landing Page |
| PHANTOM | Interactive Movie Gallery |
| WATERLINE | Liquid Glass Navigation |
| PRISM | User Authentication |
| Cinema DNA / Movie Preferences | User Preferences |
| AURA / member app Home surface | User Dashboard |
| SENTINEL | Administrator Authentication |
| Control Room | Admin Dashboard |
| ATLAS | Project Documentation |
| Consensus Repair | Decision Conclusion |

Former project labels are retained only in historical milestone evidence, this mapping, exact upstream attribution, or compatibility identifiers that cannot safely change.

## Protected Cinema Arena names

Keep these feature names and meanings:

| Name | Approved meaning |
|---|---|
| SHIORI | Primary brand |
| Cinema Arena | Collaborative movie selection |
| AI Fusion | Collective movie recommendations |
| Request Ban | Majority-based candidate removal |
| Priority Picks | Up to two preferred YES-voted movies |
| Vote Lock | Final confirmation and locking of individual ballots |
| Final Cut | Final head-to-head voting round |
| Decision Conclusion | Collective decision evaluation and resolution |

Do not replace AI Fusion with “Group Recommendations” or Final Cut with “Final Voting Round.” Decision Conclusion replaces the active feature label Consensus Repair without changing its rules.

## Primary navigation

Keep exactly these six primary categories, in this order:

1. Home
2. Discover
3. Cinema Arena
4. Social
5. Planner
6. Library

Global utility labels are Search, AI Concierge, Notifications, Profile, User Preferences, Membership, Settings and Logout. Listing a utility name does not claim that its service is implemented; unavailable functions must remain clearly labelled.

## Cinema Arena workflow

Use this sequence when describing the approved workflow:

Create or Join Room → Invite Participants → Manual Movie Nominations / AI Fusion → Adaptive Shortlist → Request Ban → Private Voting (YES / MAYBE / NO) → Priority Picks → Vote Lock → Decision Conclusion → Final Cut, when required → Collective Winner Confirmation → Movie Night Planning.

This terminology does not authorize implementation of unfinished Cinema Arena features or resolve pending thresholds, ranking, tie-resolution, incomplete-ballot or host-policy decisions. Preserve vote privacy, server authority, existing branches and host restrictions.

## Internal names and compatibility

User-facing terminology does not require changing component names, filenames, CSS selectors, storage keys, Java packages, routes, API contracts, roles or schema. Keep internal identifiers stable unless a separately approved change requires it.

In particular, preserve the current com.shiori.admin package, shiori.admin.* settings, ADMIN_* environment names, /api/admin contract and administrator role values. Keep the existing Flyway migration identity V3__SentinelRealm.sql, sentinel_* database tables, legacy sentinel profile and SENTINEL_* aliases, and local preference key shiori.cinema-dna.preview.v1. These are internal or compatibility details, not current user-facing feature names.

Exact third-party component titles remain as published in [the notice file](../frontend/THIRD_PARTY_NOTICES.md) for attribution. They are not SHIORI feature names.
