# Product

Status recorded 2026-12-08. This document owns product intent and business rules; implementation/evidence lives in [ARCHITECTURE](ARCHITECTURE.md) and [ACCEPTANCE](ACCEPTANCE.md).

## Approved identity and purpose

**SHIORI 栞 — Your Cinema. Your People.** A collaborative movie discovery, recommendation, decision-making, planning and tracking web application. Individual taste and shared decisions both matter.

Target core navigation: **Home | Discover | Cinema Arena | Social | Planner | Library**. The User Dashboard implements the shell and Home; the other five destinations are boundaries, not complete modules. Current route/access scope is recorded in [ARCHITECTURE](ARCHITECTURE.md).

The earlier academic brief described member preferences, viewing history, groups, regional streaming availability and simulated membership payments. Its original scope file was removed; the full text is unavailable. AI Fusion and preference matching are intended capabilities, not deployed services. The recommendation method for Cinema Arena remains unspecified.

## Cinema Arena: approved production behavior

1. Members add Manual Movie Nominations. AI Fusion uses collective preferences to suggest candidates; an Adaptive Shortlist forms the voting deck.

2. Request Ban removes a movie only when a strict majority of eligible members approve. Resolve nominations and requests before freezing the voting deck.

3. Each member privately votes **YES**, **MAYBE** or **NO** on shortlisted movies. Up to **two Priority Picks** are allowed across the deck, only on YES votes. Vote reasons are optional.

4. Like, Dislike, Wishlist and Watched are personal movie actions independent of Cinema Arena ballots.

5. Members may edit before Vote Lock. Only backend validation and acknowledgement lock a ballot for the current round; locked ballots cannot be modified. Individual votes stay private during active voting and the voting deadline remains visible.

6. Decision Conclusion evaluates submitted ballots after voting closes. Zero accepted movies triggers the existing bounded retry with alternatives, then reports No Match if consensus still fails. One accepted movie is selected directly. Multiple accepted movies send the two highest-ranked eligible movies to Final Cut.

7. Final Cut uses a private head-to-head vote with one vote per eligible member. The backend determines the collective winner. A tie enters the existing bounded resolution process; the host cannot pick an arbitrary winner.

8. Collective Winner Confirmation follows the member vote. The backend validates and locks the result. The host confirms that winner to proceed to Movie Night Planning without replacing it. Every member receives the final selection.

Approved workflow: Create or Join Room → Invite Participants → Manual Movie Nominations / AI Fusion → Adaptive Shortlist → Request Ban → Private Voting (YES / MAYBE / NO) → Priority Picks → Vote Lock → Decision Conclusion → Final Cut, when required → Collective Winner Confirmation → Movie Night Planning.

The Java backend is authoritative for eligibility, room state, ballot constraints, deadlines, results and transitions. Production acceptance thresholds, ranking formula, exact tie-resolution policy and incomplete-ballot handling require approval before implementation. The Landing Page Cinema Arena demonstration is explicitly simulated, not an implementation of those unspecified formulas.

## Product boundaries

- Public landing implementation/visual approval and authentication's reported manual acceptance are recorded separately from live services in [ACCEPTANCE](ACCEPTANCE.md).

- User Preferences' four-act specification and the User Dashboard shell/Home specification were supplied and approved on 2026-12-08. Their frontend implementations keep real account persistence behind injected boundaries. The User Dashboard provides catalogue discovery and personal-action interfaces, not fabricated activity or operational authentication. Full non-Home modules still need acceptance, specifications and coordinated contracts; navigation labels do not authorize their implementation.

- Membership plans, prices and limits remain pending. The legacy academic scope uses simulated payments, not real financial transactions.

- No movie hosting/distribution, integrated streaming, synchronized watch parties or native mobile application is in the current academic scope. Regional availability is discovery information.

Pending choices are centralized in [DECISIONS](DECISIONS.md); milestone sequencing is in [ROADMAP](ROADMAP.md).
