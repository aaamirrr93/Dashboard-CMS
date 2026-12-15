# Forma CMS — Next.js dashboard

An independently implemented Next.js App Router rebuild of the Figma Make
`headless-dashboard` React prototype. The original repository is used only as a
visual and functional reference; none of its source files were migrated.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui
(base-ui primitives) · React Hook Form · Zod · next-themes · Lucide React

## Getting started

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # production build
npm run start   # serve the production build
npm run lint    # eslint
```

## Run frontend + backend locally

The dashboard runs against the Java Spring Boot backend in `D:/pl/java/Backend-CMS`
(PostgreSQL 16, Flyway migrations). The browser calls `/api/v1/**` on its own origin
and Next.js proxies those requests to `API_PROXY_TARGET`.

### Prerequisites

- JDK 21 (`JAVA_HOME` must point at it; `./mvnw` uses `JAVA_HOME`, so `java` on `PATH` does not matter)
- Docker Desktop, running (PostgreSQL 16 runs in Compose)
- Node.js 20 or newer

### Backend

1. Install dependencies and create the local environment file in `D:/pl/java/Backend-CMS`:

   ```bash
   cp .env.example .env
   ```

   Edit `.env` for local development:

   - `SPRING_PROFILES_ACTIVE=dev`
   - `CMS_CORS_ALLOWED_ORIGINS=http://localhost:3000` (exact frontend origin)
   - `MEDIA_ROOT=C:/Users/<you>/forma-cms-media` (absolute Windows path outside the repository)
   - `CMS_BOOTSTRAP_ADMIN_EMAIL` and `CMS_BOOTSTRAP_ADMIN_PASSWORD` (12+ characters)
   - `CMS_WEBHOOK_ENC_KEY` (base64 of 32 random bytes; optional in dev)

2. Start PostgreSQL 16:

   ```bash
   docker compose -f docker-compose.dev.yml up -d postgres
   docker compose -f docker-compose.dev.yml ps
   ```

3. Load the environment and start the backend. Spring Boot reads real environment
   variables, not `.env`:

   Git Bash (Windows):

   ```bash
   set -a; source .env; set +a
   export JAVA_HOME="/c/Users/<you>/.jdks/openjdk-21.0.2"
   ./mvnw spring-boot:run
   ```

   PowerShell (Windows):

   ```powershell
   $env:JAVA_HOME = "C:\Users\<you>\.jdks\openjdk-21.0.2"
   Get-Content .env | Where-Object { $_ -match '^[A-Z_]+=' } | ForEach-Object {
     $name, $value = $_ -split '=', 2
     Set-Item -Path "Env:$name" -Value $value
   }
   .\mvnw.cmd spring-boot:run
   ```

   Flyway applies the migrations on startup. The backend listens on
   `http://localhost:8080`.

4. Check the backend:

   ```bash
   curl http://localhost:8080/actuator/health
   curl http://localhost:8080/v3/api-docs
   ```

   Swagger UI: `http://localhost:8080/swagger-ui.html`.

### Frontend

1. Create `.env.local` in this repository:

   ```bash
   NEXT_PUBLIC_CMS_BACKEND=http
   API_PROXY_TARGET=http://localhost:8080
   ```

   Use `NEXT_PUBLIC_CMS_BACKEND=local` to keep the local-storage fallback.

2. Install, build and start:

   ```bash
   npm install
   npx tsc --noEmit
   npm run lint
   npm run build
   npm run dev
   ```

   Open `http://localhost:3000` and sign in with the bootstrap administrator.

## Routes

| Route | Screen |
| --- | --- |
| `/` | Dashboard |
| `/content` | Content Manager (list + generated entry editor) |
| `/page-builder` | Page Builder (Dynamic Zone blocks) |
| `/media` | Media Library |
| `/content-types` | Content Types (schema modeling) |
| `/component-builder` | Components (reusable field groups) |
| `/review-queue` | Review Queue |
| `/scheduled-publications` | Scheduled Publications |
| `/menus` | Menus |
| `/locales` | Locales |
| `/settings` | Settings |
| `/users` | Users |
| `/roles` | Roles & Permissions |
| `/api-management` | API Management |
| `/webhooks` | Webhooks |
| `/activity-logs` | Activity Logs |
| `/sign-in` | Prototype sign-in / forgot password / reset password |

`Content Types`, `Components`, `Settings`, `Users`, `Roles & Permissions`,
`API Management` and `Webhooks` are restricted to the Administrator preview role
(the rest of the screens stay available). The profile menu lets you preview the
workspace as Administrator, Editor or Author.

## Project structure

```
app/
  layout.tsx                 root layout: fonts, metadata, theme + workspace providers
  globals.css                Tailwind v4 theme, shadcn tokens, Forma design tokens
  providers/theme-provider.tsx
  sign-in/                   prototype auth screen
  (workspace)/               app shell routes (sidebar + header + footer)
    (admin)/                 administrator-only route group with RoleGate
components/
  ui/                        shadcn/ui primitives
  layout/                    app shell, sidebar, header, footer, search, account dialogs
  shared/                    icon registry, logo, page header, badge, avatar, modal, form fields
config/navigation.ts         navigation, descriptions and role rules
features/
  workspace/                 workspace provider (toasts, logs, unread state)
  dashboard/ content/ content-modeling/ media/ page-builder/ publishing/ administration/ auth/
lib/
  seed-data.ts               seed snapshot: schemas, entries, assets, workspace config
  workspace-store.ts         async external store: load, optimistic buffers, write queue
  content/
    repository.ts            backend-agnostic ContentRepository contract
    local-storage-repository.ts  the only module that touches localStorage
    migrations.ts            versioned snapshot creation, v2/legacy migration, recovery
    values.ts                content value helpers (coercion, formatting, block ids)
    index.ts                 repository singleton factory
  utils.ts
schemas/
  content.ts                 entry-data validator and defaults generated from a Schema
  forms.ts                   Zod schemas and the declarative form builder
types/
  content.ts                 canonical typed content model (single source of truth)
  workspace.ts               presentation aliases (Schema, Entry, Role, nav types)
public/icons/                original favicon
```

## Behaviour and data

The prototype is entirely client-side, but every screen reads and writes through
a backend-agnostic repository (`lib/content/repository.ts`). Its only
implementation today is `createLocalStorageRepository`, and it is the only
module that touches `localStorage`; swapping in an HTTP client is a single-module
change and the views do not move.

Workspace content persists under `forma-workspace-v5` as one versioned snapshot
(schemas, entries, assets, API clients, webhooks, config, preview role and
migration records). Fields carry stable machine keys (`entry.data` is keyed by
them, never by a label), schemas and entries carry stable ids, and all
timestamps are ISO strings. `Entry.title` is derived from `Schema.titleField` on
every save (one helper, used by the store and the migrations), so it cannot
drift from the entry data.

Roles use stable ids (`super-admin`, `administrator`, `editor`, `author`) and
store granted actions per module (`Record<module, action[]>`). Navigation,
screen gates and publish actions read those permissions, never role names.
Locales drive the content manager's filters, editor direction and translation
list, so a locale added in the Locales screen appears there immediately. API
clients persist their scopes, status and token prefix; webhooks persist their
events, enabled state, secret prefix and delivery history.

The `forma-workspace-v4`, `forma-workspace-v3` and `forma-workspace-v2` snapshots and the older
prototype keys (`forma-schemas`, `forma-entries`, `forma-role`) are read once
and migrated: display-name data keys become field keys, display-name schema
references become schema ids, numeric entry ids become stable string ids,
author names resolve to user ids, display sizes/dates become bytes and ISO
timestamps, legacy role names map to stable role ids with permissions
(user `roleId` references are remapped with them), and dotted API identifiers
are rewritten to the backend's dashed form (`sections.hero` -> `sections-hero`)
together with every field and block reference to them. Strings, lists,
numbers, booleans, media names and relations are coerced into their typed
values, anything unresolvable is preserved under internal `__legacy*` keys,
block instances receive stable ids, and a migration record is appended. Previous
keys are never rewritten. An unreadable payload is copied to
`forma-workspace-v5-corrupt`, and the workspace is rebuilt from the legacy keys,
or from the seed when none are usable.

The store loads once on mount, keeps a module-level optimistic buffer so two
synchronous saves compose, commits a collection only after the repository write
resolves, and reports write failures through the toast channel. `setEntries`,
`setSchemas` and `setConfig` return promises; a reader that does not await one
keeps seeing the last persisted snapshot. Workspace config (roles, locales,
menus, users and settings) saves through the same seam, so administrative edits
persist with the rest of the workspace.

Entry editors are generated from the schema: `schemas/content.ts` builds the
validator and defaults for a content type, and `DynamicForm` renders and writes
typed values (`AssetRef`, `EntryRef`, block instances, numbers, booleans, lists).
The remaining forms use React Hook Form with Zod resolvers and `z.infer` types,
including media metadata, settings, content-type/field dialogs and the sign-in
screens.

## Known limitations

- No backend, database, authentication, scheduler, email or external API is
  connected. Every save action is stored locally and reported through a toast.
- API client tokens are demonstrative strings (only a token prefix is stored),
  and webhook deliveries are simulated; no network requests are made.
- Media uploads live only in the current browser session (object URLs).
- Relative timestamps render an absolute date during prerender and the first
  client render, then refresh about once a minute in the browser.
