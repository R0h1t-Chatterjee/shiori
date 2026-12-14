# Developer setup

## Admin security setup

The current checkout includes the admin backend and frontend adapter. The [admin security guide](ADMIN-SECURITY.md#safe-validation-and-evidence-limits) documents isolated PostgreSQL verification and the [console provisioning procedure](ADMIN-SECURITY.md#provisioning-lifecycle). No shared database operation is authorized here. Spring startup runs Flyway; do not start it against shared data as a UI preview.

Activate the `admin` profile and supply the `ADMIN_*` settings from a private runtime configuration. `ADMIN_TOTP_KEY` must contain a durable Base64-encoded 32-byte key. Secure cookies default to true; HTTP-only development requires explicit loopback binding and the false override. Vite proxies `/api/admin` to `127.0.0.1:8080`. The previous `sentinel` profile and `SENTINEL_*` values remain compatibility aliases. Browser and production infrastructure acceptance are separate.

Development-only `/dev/preview` previews splash variants, spiral/static fallback, dissolve treatment and non-authenticating authentication states. It reuses the existing catalogue configuration. The preview creates no authenticated session.

This guide owns repository-wide setup. [Frontend](../frontend/README.md) and [backend](../backend/README.md) guides own their runtime details. Commands use actual scripts/configuration, not an assumed monorepo build.

## Requirements

| Tool | Verified source / local check |
|---|---|
| Bun | Approved manager; 1.4.5 used locally; `frontend/bun.lock` is authoritative |
| Node.js | Installed Vite 7.3.8 declares `^20.19.0 \|\| >=22.12.0`; local checks used 26.13.0. No project engine pin exists. |
| Java | Current backend POM targets **25**. The backend guide records the available Maven compile command. |
| Maven | Required for backend compilation; there is no Maven wrapper in this checkout. |

No exact Bun/Maven minimum has been approved or pinned. Observed versions are not a guarantee for every platform.

## Frontend installation and checks

```bash
cd frontend
bun install --frozen-lockfile
bun run dev
```

The retained **frontend** `package-lock.json` is historical and differs from its manifest. Do not mix frontend package-manager installs or delete it without coordinated approval. repository handover adds root documentation scripts; concurrent work also added root Neon dependencies/configuration and a separate root lockfile. Preserve that work without treating it as a connected production service or approved auth replacement. No root install/Neon command is needed for the documentation scripts.

Run `bun run typecheck`, `bun run test` and `bun run build` from `frontend/`. `bun run preview` serves production output with no development catalogue proxy or preview bypass. The Vite terminal reports the actual port; development binds to loopback by default.

## Optional live movie catalogue

Create `frontend/.env.local` locally using the empty names in [the example](../frontend/.env.example). Set `TMDB_API_KEY` to the **TMDB API Read Access Token**, without a `Bearer` prefix. This variable name is retained, but the proxy uses Bearer authorization in a header, not a query-string API key. Never use a `VITE_` prefix.

Restart development after local configuration changes. No token is required for fixture tests. Missing/unauthorized/rate-limited catalogue access produces honest failure states; optional preference collection remains available. Never send credentials through chat or copy real environment contents into documentation.

## Routes and production limitations

| Route | Access |
|---|---|
| `/`, `/login`, `/register`, `/forgot-password`, `/reset-password` | Public landing/auth interfaces |
| `/admin/login` | Separate administrator interface; authority is server-controlled |
| `/admin/dashboard` | Server-verified Super Admin dashboard or restricted Moderator view |
| `/onboarding` | Fresh incomplete-member session; completed/admin sessions bypass |
| `/app/home` | Fresh completed-member session; Home inside persistent shell |
| `/app/discover`, `/app/arena`, `/app/social`, `/app/planner`, `/app/library` | Guarded boundaries, not complete modules |
| `/dev/onboarding`, `/dev/app/home`, sibling `/dev/app/*` modules, `/dev/preview`, `/dev/optics` | Development only; no production session is created; routes are gated by `import.meta.env.DEV` |

The member AuthAdapter is configured before React renders and calls the same-origin `/api/auth` contract. Run the backend with an explicitly local/disposable datasource and the `dev` terms fixture for end-to-end development; never point an ordinary preview startup at shared Neon. Production terms/email verification and deployed routing remain unverified. Onboarding preference persistence and MovieCatalog/account-personal-action adapters have their own integration boundaries. The administrator adapter calls `/api/admin`; host SPA history rewrites remain unverified. See [API Contracts](API-CONTRACTS.md).

## Backend

The [backend guide](../backend/README.md) describes the source in this checkout. Backend compilation is separate from frontend verification; a passing compile does not prove database connectivity, production deployment or member authentication integration. Backend Git operations remain owner-controlled.

## Repository documentation

From the root, with no documentation dependency installation:

```bash
bun run docs:check
bun run docs:test
```

The validator checks relative links/headings, map coverage, disclosure balance and owned SVG safety/structure. It does not validate external websites, optical paint or live services. See [maintenance](README.md#maintenance).
