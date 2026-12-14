<div align="center">
  <img src="docs/assets/shiori-mark.svg" width="88" alt="SHIORI mark" />
  <h1>SHIORI 栞</h1>
  <p><strong>Your Cinema. Your People.</strong></p>
  <p>A cinematic social experience for discovering one great movie together.</p>

  <p>
    <img src="docs/assets/badge-react.svg" alt="React" />
    <img src="docs/assets/badge-typescript.svg" alt="TypeScript" />
    <img src="docs/assets/badge-vite.svg" alt="Vite" />
    <img src="docs/assets/badge-bun.svg" alt="Bun" />
    <img src="docs/assets/badge-java.svg" alt="Java 25" />
    <img src="docs/assets/badge-spring.svg" alt="Spring Boot" />
    <img src="docs/assets/badge-tmdb.svg" alt="TMDB" />
  </p>

  <p>
    <a href="#the-shiori-loop">Explore the loop</a> ·
    <a href="#inside-the-experience">Inside SHIORI</a> ·
    <a href="docs/SETUP.md">Start building</a> ·
    <a href="docs/ROADMAP.md">Roadmap</a> ·
    <a href="backend/README.md">Backend status</a>
  </p>
</div>

<p align="center">
  <img src="docs/assets/shiori-readme-hero.svg" width="100%" alt="SHIORI — an animated obsidian cinema stage with amber glass reels." />
</p>

<p align="center"><sub>Discover a feeling. Decide together. Make the night count.</sub></p>

---

## The SHIORI loop

Movie night should not dissolve into twenty open tabs and one exhausted group chat.
SHIORI turns taste into a shared cinema moment:

```text
  YOUR TASTE  →  CINEMA DNA  →  SHARED DISCOVERY  →  ARENA DECISION  →  MOVIE NIGHT
```

> [!NOTE]
> **Now playing:** a React cinematic experience backed by a live Java/Spring Boot
> service, Neon PostgreSQL and Render deployment. The browser authentication
> adapter and OTP flows are the next integration milestone.

## Four cuts of the experience

<table>
  <tr>
    <td width="25%" valign="top">
      <h3>🎞️ PRISM</h3>
      <p><strong>Enter the cinema.</strong><br />Member and administrator identity surfaces with a deployed session-auth foundation.</p>
    </td>
    <td width="25%" valign="top">
      <h3>🧬 CINEMA DNA</h3>
      <p><strong>Find your pattern.</strong><br />A four-act preference journey that turns individual taste into a useful signal.</p>
    </td>
    <td width="25%" valign="top">
      <h3>🌌 AURA</h3>
      <p><strong>Make it yours.</strong><br />A cinematic home shell for discovery, search and personal movie context.</p>
    </td>
    <td width="25%" valign="top">
      <h3>🎬 ARENA</h3>
      <p><strong>Choose together.</strong><br />The shared room for movie decisions, ballots and future consensus flows.</p>
    </td>
  </tr>
</table>

## Inside the experience

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>PRISM identity</h3>
      <p>Optical glass interfaces for the member and administrator entry points. The backend foundation currently supports CSRF-protected registration, login, session lookup and logout.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Cinema DNA</h3>
      <p>Four acts of intentional questions, interactive preference signals and a cinematic reveal. Persistence is kept separate until the server contract is ready.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>AURA shell</h3>
      <p>A six-destination application shell with Home, search, movie details and optical materials. Product modules are being delivered as separate milestones.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Cinema Arena</h3>
      <p>A collaborative direction for rooms, ballots and a final shared choice. Production voting, ranking and tie rules remain intentionally unresolved.</p>
    </td>
  </tr>
</table>

<details>
<summary><strong>What is live right now?</strong></summary>

<br />

| Layer | State | Evidence |
|---|---|---|


</details>

## How the pieces fit

```mermaid
flowchart LR
  Public[Public landing] --> Prism[PRISM identity]
  Prism -->|server-confirmed member| DNA[Cinema DNA]
  DNA --> Aura[AURA home]
  Aura --> Catalog[Movie catalogue]
  Aura --> Arena[Cinema Arena]
  Arena --> Choice[One shared movie night]
  style Prism fill:#ffc247,color:#090d11,stroke:#ffc247
  style Choice fill:#36d399,color:#090d11,stroke:#36d399
```



```bash
cd frontend
bun install --frozen-lockfile
bun run dev
```

### Backend checks

```bash
cd backend
mvn test
```

The application keeps catalogue-unavailable states honest when no TMDB token is
configured. For live development data, configure `TMDB_API_KEY` locally as
documented in the [frontend guide](frontend/README.md#local-catalogue-configuration).
Never give that variable a `VITE_` prefix or commit its value.

### Useful routes

| Route | Purpose |
|---|---|
| `/` | Public landing |

| `/dev/onboarding` | Isolated Cinema DNA preview |
| `/dev/app/home` | Isolated AURA preview |
| `/dev/optics` | Optical material playground |
| `/dev/eclipse` | Splash/gallery/dither and non-authenticating PRISM V3 previews |



## Project map

| Location | Responsibility |
|---|---|
| [frontend/](frontend/README.md) | Landing, PRISM, Cinema DNA, AURA, catalogue adapter and tests |
| [backend/](backend/README.md) | Java/Spring Boot API, security, PostgreSQL migrations and deployment status |
| [docs/](docs/README.md) | Product, design system, decisions, setup and evidence |
| [scripts/](scripts/check-docs.ts) | Dependency-free documentation and SVG checks |

The [repository map](docs/REPOSITORY-MAP.md) explains important source files and
nested directories. Generated output, dependency caches and private environment
files are excluded from that map.

## Roadmap signal

Landing, PRISM, Cinema DNA and AURA frontend milestones are implemented, with
acceptance provenance recorded individually. Base backend authentication, account
persistence, Neon connectivity and production deployment are complete for the
current foundation.



[Roadmap](docs/ROADMAP.md) · [Acceptance evidence](docs/ACCEPTANCE.md) ·
[Decisions](docs/DECISIONS.md) · [Changelog](CHANGELOG.md)

## Team

Shreejit Mondal · Rohit Chatterjee · Soumyadeep Santra · Samriddha Dey

See [Contributing](CONTRIBUTING.md) for setup, ownership, review expectations and
proposed team conventions. Implementation agents follow [AGENTS.md](AGENTS.md);
repository owners perform Git write operations manually.

## Attribution and licensing

This product uses the TMDB API but is not endorsed or certified by TMDB. Regional
availability data is provided by JustWatch via TMDB. Listings may change; SHIORI
does not host, distribute or stream movies. Payments in the academic scope are
simulated; no real financial integration is implied.

The README mark and hero are original, repository-hosted SVGs with no external
resources or tracking. Reference components, fonts, artwork and redistribution
obligations are recorded in [third-party notices](frontend/THIRD_PARTY_NOTICES.md).
The team has not selected a project licence; ATLAS does not grant licensing
clearance or add a code-of-conduct policy .

<br />

<div align="center">
  <strong>栞 — keep the story of a great movie night.</strong><br />
  <sub>Discover · Decide · Connect · Experience</sub>
</div>
