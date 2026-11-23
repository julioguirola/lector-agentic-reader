<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Stack

- Next.js 16 (App Router), React 19, React Compiler enabled (`reactCompiler: true`), Tailwind v4, pnpm 12.
- Package manager: **pnpm** (`packageManager: pnpm@12.18.0`). Use `pnpm`, not `npm`/`yarn`.
- ORM: Drizzle ORM + PostgreSQL (`pg`); db client at `src/db/db.ts` (`drizzle({ connection: { connectionString: process.env.DATABASE_URL } })`). Schema: `src/db/schema/index.ts`. Migrations live in `drizzle/`.
- Logger: Pino (`src/lib/logger.ts`) as `logger`. Use `logger.info(...)`, not `console.log`.
- UI: shadcn/ui (`style: base-lyra`, RSC, Tailwind CSS variables, Remix icons); aliases in `components.json` (`@/components`, `@/lib`, `@/components/ui`, `@/hooks`).

## Commands

- `pnpm dev` — dev server on http://localhost:3000 (Turbopack)
- `pnpm build` — production build (`next build`)
- `pnpm start` — production server (`next start`)
- `pnpm lint` — ESLint (`eslint-config-next`)
- `pnpm migration:generate --name=<name>` — generate a Drizzle migration
- `pnpm migration:migrate` — apply migrations to the database
- No `test` or `typecheck` script is defined. Typecheck with `pnpm exec tsc --noEmit` if needed.

## Database

- Local Postgres: `docker-compose.yml` runs `pgvector/pgvector:0.8.7-pg18-trixie` on port 5432 (`lector-db` / `lector-user` / `lector-pw`).
- `.env*` is gitignored. Create a local `.env` (tracked sample in `.env`) with at least `DATABASE_URL`, `GOOGLE_CLIENT_ID/SECRET`, `SECRET_KEY`, `NEXTAUTH_URL`.
- Local `DATABASE_URL=postgres://lector-user:lector-pw@localhost:5432/lector-db`.
- Generate migrations only with `pnpm migration:generate`. Never create migration files by hand in `drizzle/`.

## UI conventions

- All user-visible text in English (no Spanish in UI strings, errors, labels, placeholders).
- Don't recreate shadcn/ui components that already exist; add missing ones with `pnpm dlx shadcn@latest add <component>`.
- Wrap `UserAvatar` in `React.memo`.
- Async UI components: parent wraps with `<Suspense fallback={<Skeleton ... />} />`; add `loading.tsx` per route segment so users never see a blank screen.
- Charts: Recharts v3 via shadcn `ChartContainer`/`ChartTooltip`/`ChartLegend` from `@/components/ui/chart`; see `docs/charts.md`. Always set `min-h-*`/`aspect-*` on `ChartContainer`.

## Imports & paths

- Path alias `@/*` → `./src/*` (`tsconfig.json`).
- App Router: `src/app/layout.tsx` + `src/app/page.tsx`; route handlers under `src/app/api/.../route.ts`; Server Actions in `actions.ts` files (body limit 100 MB).
- Next.js 16 quirks: `cacheComponents: true`, `partialPrefetching: true`, Tailwind loaded via `@tailwindcss/turbopack` loader.
