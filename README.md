# Soul Society

A private, Bleach-inspired personal life progression RPG themed around Soul Reaper training, Zanpakuto releases, and Bankai progression. Built with React, Three.js / React Three Fiber, Node.js, Express.js, PostgreSQL, password-based accounts, and an offline-capable PWA sync engine.

## Core Architecture

- **Frontend (`client/`)**: React 18, Vite, React Router, Playmaker-inspired editorial CSS tokens, Framer Motion, GSAP (`ScrollTrigger`), Lottie (`lottie-react`), Rive (`@rive-app/react-canvas`), Recharts, IndexedDB (`idb`), and Service Worker (`public/sw.js`).
- **Backend (`server/`)**: Node.js, Express.js, PostgreSQL (`pg`), Helmet, CORS, Rate Limiting, scrypt password hashes, HttpOnly/SameSite Cookie Sessions, CSRF double-submit protection, Zod validation, and optional AI Mentor abstraction (OpenAI / Anthropic / Gemini + deterministic offline-capable fallback).

## Prerequisites

- **Node.js** 20+
- **PostgreSQL** 15+ (tested with PostgreSQL 18)

## Local Setup

1. **Create PostgreSQL database**:
   ```sql
   CREATE DATABASE shadow_system;
   ```
2. **Configure environment**:
   Copy `.env.example` to `.env` in `e:\DungeonTracker\.env` and fill in:
   - `DATABASE_URL`
   - `SESSION_SECRET` (64+ random characters)
   - `OWNER_EMAIL` (optional; when `REGISTRATION_OPEN=false`, restricts registration to this email)
   - `OWNER_PASSWORD` (optional; when set with `OWNER_EMAIL`, creates the owner account on first server startup only; configure it as a secret in the hosting dashboard)
   - `OWNER_NAME` (optional; defaults to `Sung Jinwoo`)
   - `OWNER_SETUP_TOKEN` (required for initial owner registration when automatic owner provisioning is not configured)
   - `REGISTRATION_OPEN` (set to `true` to allow account registration beyond the initial owner)
3. **Install dependencies**:
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
4. **Run database migrations & seeds**:
   ```bash
   npm run migrate
   npm run seed
   ```
5. **Start development servers**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173` (and `http://<YOUR_LAN_IP>:5173` for mobile devices on the same Wi-Fi)
   - Backend API: `http://0.0.0.0:4000` (prints all local LAN IPv4 addresses on boot)

## Local Network & Mobile Access

- Backend binds to `0.0.0.0` (`HOST=0.0.0.0`) and automatically allows RFC1918 private LAN CORS origins (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`) when `ALLOW_LAN_ORIGINS=true` (enabled by default in development).
- Vite binds with `host: true` and proxies `/api` to `http://localhost:4000`, so opening `http://<PC_LAN_IP>:5173` on your phone routes API calls seamlessly with cookies intact.
- If your phone cannot connect, allow inbound TCP ports `5173` and `4000` in Windows Defender Firewall on your Private network profile.

## Accounts

- Accounts use email and passwords (minimum 12 characters); passwords are stored as scrypt hashes.
- To provision the owner automatically on a fresh hosted database, set `OWNER_EMAIL`, `OWNER_PASSWORD`, and optionally `OWNER_NAME` in the server's environment. Startup creates that account and its Hunter data only if the email is not already present. Subsequent deploys preserve the account, password, and progression; this is not a database reset. Never put the real password in source control. If the owner account already exists, startup will not change its password.
- If you are not using automatic owner provisioning, set `OWNER_SETUP_TOKEN` to a long random secret before creating the owner account. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. The setup key is required for the initial account and configured owner registrations; ordinary signups do not need it when `REGISTRATION_OPEN=true`.
- With `REGISTRATION_OPEN=false`, registration is restricted to the configured `OWNER_EMAIL` (or to the first account if no owner email is configured). Use `REGISTRATION_OPEN=true` to allow public registration.
- Existing Google-authenticated owner accounts can be migrated by choosing Register with the same owner email and `OWNER_SETUP_TOKEN`. Other existing accounts can set a password from Settings while their session is active. There is no email-based password reset configured.

## Hosted Frontend

- Production requests use same-origin `/api` URLs, which Vercel proxies to `https://shadow-system-c637.onrender.com`. This keeps the session cookie first-party in the browser. Local development also uses same-origin `/api` URLs, proxied by Vite to `localhost:4000`.
- The API explicitly allows the production Vercel origin for CORS. Production cookies are secure; the Vercel rewrite keeps browser requests same-origin so the default `SameSite=Lax` session cookie can be sent.
- Vercel deployments use the repository-root `vercel.json` when the project Root Directory is the repository root, or `client/vercel.json` when the Root Directory is `client`. Do not combine a `client` Root Directory with commands that use `--prefix client`. A platform-level `NOT_FOUND` response with a Vercel trace ID means the URL did not resolve to a deployed page or function; API endpoints must use the Express API origin.

## Manual Database Reset

Normal server startup initializes a fresh database and preserves existing data. On hosts without shell access, a deliberate one-time reset can be triggered through the service environment:

1. Back up the hosted database first. This permanently deletes existing accounts and progression.
2. In the backend host's environment settings, set `DB_RESET_TOKEN` to a new random value at least 32 characters long. Keep `OWNER_EMAIL`, `OWNER_PASSWORD`, and `OWNER_NAME` configured.
3. Redeploy/restart the backend. On startup, the app resets the `public` schema, reapplies migrations, seeds catalogs, and recreates the owner. It records only a hash of the reset token in a separate schema so the same token will not reset the database again on future restarts/deploys.
4. After confirming the app is initialized, remove `DB_RESET_TOKEN` from the host settings. To intentionally reset again later, set a different random token.

The reset token is a destructive admin control: do not expose it to frontend builds or commit it to source control. The manual `npm run db:reset` command remains available for hosts with shell access.

## Testing & Verification

```bash
npm test
npm run build
```

## Visual & Audio Assets

Bleach character artwork lives in `client/public/assets/Bleach/` and supplies the Soul Society, Zanpakuto, Hollow Incursion, Soul Realms, and Gotei 13 screens. Legacy SVGs remain as compatibility fallbacks. Custom artwork can still be uploaded from the Design Assets screen.
