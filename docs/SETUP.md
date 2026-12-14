# Developer setup

## SENTINEL safe setup

SENTINEL and member-auth R03–R05 are implemented in the current backend checkout. The [SENTINEL guide](SENTINEL.md#safe-validation-and-evidence-limits) gives exact admin boundaries and [console provisioning procedure](SENTINEL.md#provisioning-lifecycle). Member auth integration evidence and current contracts are in [Acceptance](ACCEPTANCE.md#member-authentication-r03-r05) and [API Contracts](API-CONTRACTS.md). No Neon access was used for local tests. Ordinary Spring startup runs Flyway; do not start it against shared team data as a UI preview.

Activate the `sentinel` profile with externally injected key/settings from the empty [backend example](../backend/.env.example). TOTP key is base64-encoded32 bytes and must remain durable/private. Secure cookies default true; HTTP-only development requires explicit loopback binding and false override. Vite proxies only `/api/admin` to127.0.0.1:8080. Member/TMDB configuration remains unchanged. Browser and production infrastructure acceptance are separate.

ECLIPSE update: development-only `/dev/eclipse` previews splash variants, spiral/static fallback, isolated dither and non-authenticating PRISM V3 states. The existing catalogue configuration is reused. The integration checkout now contains owner-merged backend source; historical documentation-only snapshot notes below do not authorize backend changes or imply runtime integration.

This guide owns repository-wide setup. [Frontend](../frontend/README.md) and [backend](../backend/README.md) guides own their runtime details. Commands use actual scripts/configuration, not an assumed monorepo build.

## Requirements

| Tool | Verified source / local check |
|---|---|
| Bun | Approved manager; 1.4.5 used locally; `frontend/bun.lock` is authoritative |
| Node.js | Installed Vite 7.3.8 declares `^20.19.0 \|\| >=22.12.0`; local checks used 26.13.0. No project engine pin exists. |
| Java | Current backend POM targets **25**; the isolated run used Java 25.0.5.1. |
| Maven | Current backend POM; the full isolated clean test completed with Maven. |

No exact Bun/Maven minimum has been approved or pinned. Observed versions are not a guarantee for every platform.

## Frontend installation and checks

```bash
cd frontend
bun install --frozen-lockfile
bun run dev
```

The retained **frontend** `package-lock.json` is historical and differs from its manifest. Do not mix frontend package-manager installs or delete it without coordinated approval. ATLAS adds root documentation scripts; concurrent work also added root Neon dependencies/configuration and a separate root lockfile. Preserve that work without treating it as a connected production service or approved auth replacement. No root install/Neon command is needed for the documentation scripts.

Run `bun run typecheck`, `bun run test` and `bun run build` from `frontend/`. `bun run preview` serves production output with no development catalogue proxy or preview bypass. The Vite terminal reports the actual port; development binds to loopback by default.

## Optional live movie catalogue

Create `frontend/.env.local` locally using the empty names in [the example](../frontend/.env.example). Set `TMDB_API_KEY` to the **TMDB API Read Access Token**, without a `Bearer` prefix. This variable name is retained, but the proxy uses Bearer authorization in a header, not a query-string API key. Never use a `VITE_` prefix.

Restart development after local configuration changes. No token is required for fixture tests. Missing/unauthorized/rate-limited catalogue access produces honest failure states; optional preference collection remains available. Never send credentials through chat or copy real environment contents into documentation.

## Routes and production limitations

| Route | Access |
|---|---|
| `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/terms` | Public landing/auth interfaces; `/terms` shows the server's development-only fixture when explicitly enabled |
| `/admin/login` | Separate administrator interface; authority is server-controlled |
| `/onboarding` | Fresh incomplete-member session; completed/admin sessions bypass |
| `/app/home` | Fresh completed-member session; Home inside persistent shell |
| `/app/discover`, `/app/arena`, `/app/social`, `/app/planner`, `/app/library` | Guarded boundaries, not complete modules |
| `/dev/onboarding`, `/dev/app/home`, sibling `/dev/app/*` modules, `/dev/optics` | Development only; no production session is created |

The Spring member AuthAdapter is configured for same-origin relative `/api` requests. Production registration remains closed until published terms are configured, and this milestone does not implement onboarding preference persistence, email verification or Google/recovery/passkey backend operations. Host SPA history rewrites and browser completion remain unverified. See [API Contracts](API-CONTRACTS.md).

## Backend

The current [backend guide](../backend/README.md) owns Java/Maven commands and the isolated database test gate. The `dev` profile allows only loopback Vite origins and uses non-Secure cookies for local HTTP; production defaults retain Secure cookies, exact production origin and closed registration. No Neon connection or production test is authorized by this local evidence.

## Repository documentation

From the root, with no documentation dependency installation:

```bash
bun run docs:check
bun run docs:test
```

The validator checks relative links/headings, map coverage, disclosure balance and owned SVG safety/structure. It does not validate external websites, optical paint or live services. See [maintenance](README.md#maintenance).
