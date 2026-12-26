---
title: "Gotchas"
description: "High-signal traps in the Fenod stack."
verified: 2026-10-11
---

## Stack Contract Wins

If a skill, scaffold, or blog-shaped page disagrees with [stack-contract.md](stack-contract.md), follow the contract. Stale monorepo/Alchemy/Node 22 examples are fossils.

## Day-One Is One Package

Do not scaffold `apps/web` + `apps/server` + four packages + Turborepo + Alchemy for a single SME app. Start as one package on Workers. Grow on triggers in the Stack Contract.

## Hono/ORPC Are Not Automatic

TanStack Start server functions are enough until you need a real API boundary or non-UI clients. Adding Hono + ORPC on day one is optional cost, not law.

## Wrangler Token Override

If `CLOUDFLARE_API_TOKEN` is exported locally, Wrangler may use it instead of OAuth and fail with confusing permission errors.

```bash
env -u CLOUDFLARE_API_TOKEN wrangler ...
```

## cf Is Not a Drop-in Project Command

Optional `cf` beta resource commands can coexist with Wrangler, but use separate login/account selection and default to **remote** data. They do not read the Wrangler account config. Local command discovery/schema inspection needs no credentials. Do not run `cf dev`, `cf build` or `cf deploy` before a deliberate project migration: automatic config can replace entry points/bindings and rewrite scripts. See [Cloudflare tooling](cloudflare-tooling.md).

## Client Editing Changes the Astro Runtime

Static Astro remains the default for developer-maintained content. For direct client edits, prefer the [Astro + EmDash candidate](astro-emdash.md) with SSR, D1 and R2; it still needs a Fenod pilot. CMS internals keep their supported database/auth adapters. Access auth protects `/_emdash/*`, including the API, and is an exclusive production login mode; CMS roles still apply. SSR publishing avoids rebuilds only when the page reads published content at request time and caches follow the update policy. Prerendered routes still need a rebuild.

EmDash 1.4+ requires plugin `ctx.*` calls to be awaited: `await ctx.getUser()`, `await ctx.storage.get()`. Not awaiting them will fail at runtime. This applies to all plugin context methods that access async resources.

EmDash 1.4+ removed the implicit `no-cache` header on CMS pages. Set an explicit `Cache-Control` with a bounded TTL so published content is not stale in browser caches. See the [CMS recipe](astro-emdash.md).

EmDash 1.5 adds stricter TypeScript checks on `emdash()` options and `.astro` props. Unknown config keys or component props now fail `astro check`. Review type errors after upgrading and remove typos or unrecognized options.

EmDash 1.5 moves plugin KV state from D1 to Workers KV. When upgrading from 1.4 or earlier, run the coordinated ctx.kv migration during a maintenance window. Do not use auto mode for this upgrade. See the [CMS recipe](astro-emdash.md).

## Cloudflare Token Scope

Never use the Global API Key. Prefer one resource-scoped token per job: Worker deploy, Pages deploy, D1 migration, R2 upload, DNS edit, read-only logs/analytics.

## Secrets: Deadbolt for dev, Worker secrets for production

Local secret files are kept in the **Deadbolt** `dev` vault; deployed values are Worker secrets. No Infisical or Bitwarden Secrets Manager. Never put production secrets in the `dev` vault or commit real `.env` files.

## D1 Is SQLite

Do not assume Postgres features, extensions, or migration behavior. Escape to Postgres only on Stack Contract triggers.

## D1 Batch Atomicity Is Not `Promise.all`

`Promise.all` starts independent statements; it does not make a multi-table write atomic. Use Drizzle `db.batch` for statements that must commit or roll back together. A read performed before the batch can become stale, so recheck the invariant inside the batch. A conditional update or compare-and-set that affects zero rows does not fail the batch by itself: inspect its result when no later writes depend on it, or make a later statement fail a database constraint when the guarded write lost the race. Test a real failure after the first statement and prove that no partial rows remain.

## D1 and R2 Are Not One Transaction

D1 and R2 cannot commit atomically together. Persist an explicit lifecycle state in D1, write the object to an idempotent R2 key, then finalize the D1 metadata. On failure, store a non-success state and let a retry reuse the same immutable identifier instead of consuming another one. Define how stale in-progress states recover before production; never label a document issued while its required object is unavailable.

## Parallel N+1 Is Still N+1

`Promise.all(rows.map(loadDetail))` still issues one or more database reads per row. On Workers/D1, this can queue subrequests and dominate page latency. Use scoped set-based reads and test query counts as fixtures grow. Fetching all history once is not server pagination. See [Diagnose slow data loading](recipes.md#diagnose-slow-data-loading).

## Router Preload Is Not Query Freshness

Do not copy `defaultPreloadStaleTime: 0` into a loader-only app without a reason: it can refetch data already loaded by intent preloading. That setting fits a Query-owned cache only when loaders actually use Query. Cache private data per user and invalidate it after writes; retain server authorization even when a parent route already checked the session.

## Browser Stores Need a Stable SSR Snapshot

With `useSyncExternalStore`, `getServerSnapshot` must produce the same initial value on the server and during browser hydration. Do not return a module-level store populated from localStorage or development fixtures in the browser while SSR sees an empty store. For browser-only data, use a stable empty snapshot for SSR/hydration, then let `getSnapshot` expose the browser state. Test hydration with populated storage; an empty-store SSR test alone can miss the bug. Do not hide the mismatch with `suppressHydrationWarning`.

## KV Is Not a Database

Eventually consistent config/cache only. Relational/transactional data stays in D1 (or Postgres when chosen).

## R2 Is Object Storage

Files/blobs in R2. Metadata, ownership, lifecycle state in D1.

## Better Auth Secrets

`BETTER_AUTH_SECRET` must be real, long, and server-only. Placeholders only in `.env.example`.

## TanStack Start and Cloudflare

Check Worker compatibility before adding Node-only packages. Workers are not a full Node server.

## AI Gateway Provider Keys

Production default: AI Gateway stored keys/BYOK. Direct provider keys in Worker secrets are exceptions.

## Email Split

- Inbound: Cloudflare Email Routing / Email Workers
- Transactional outbound: Resend or Postmark
- Marketing: lifecycle platform

Agents do not send arbitrary email.

## Live Queries Are Not Convex

Default is `invalidateQueries`. D1 has no change feed. A Durable Object room is an escalation, billed, and every write must `notify()`.

## Cloudflare Access Is the Preview Gate

Staging/admin/preview hosts: Access. Public sites: no. Better Auth still owns app sessions.

## compatibility_date Is a Deliberate Bump

New Workers: today's date + `observability.enabled`. That enables logs only; traces need `observability.traces.enabled` (see `examples/smoke/wrangler.jsonc`). Do not paste `nodejs_compat` onto dates `>= 2026-08-04`. Bump a live date only after `wrangler types` and the ship gate.

## Nub Is Not the Package Manager

Optional laptop: `nub run` / `nubx`. Repo law stays **pnpm**, pinned by `packageManager` and `pnpm-lock.yaml`. Do not `nub pm use nub`. Update pnpm deliberately through its official release channel; do not assume the npm `latest` tag selects the intended major.

## Shadcn Means the Official CLI

When a task asks for a shadcn component or block, use `pnpm dlx shadcn@latest add <item>`. Do not substitute custom primitives or a similar layout. Customize the installed component only after the official baseline exists.

## Oxlint + Oxfmt, Not ESLint/Prettier

Lint is Oxlint, format is Oxfmt. Do not add ESLint, Prettier, Biome, or Ultracite beside them “for completeness.”

## TypeScript 7 Needs a Tooling Check

Use stable TypeScript 7 `tsc` for typechecks. Do not retain `@typescript/native-preview` / `tsgo` by habit. TypeScript 7 does not yet expose the historical compiler API; keep the TypeScript 6 compatibility package only when a proven tool still needs it. Install both side by side: `"@typescript/native": "npm:typescript@^7.0.2"` provides `tsc`; `"typescript": "npm:@typescript/typescript6@^6.0.2"` keeps the API for peers such as `@typescript-eslint/parser` (pulled in by `@shadcn/lint`, which requires `<6.1`). Pointing `typescript` at 7.x breaks those tools.

## Alchemy Is Not Default Deploy

Default is Wrangler or Workers Builds Git-connect. Shared resources, stages/previews and ownership needs are reasons to **evaluate Alchemy 2**, not automatic adoption thresholds. It is still beta: pin a pilot and prove adoption, isolation and state recovery before client production. One CMS Worker + D1/R2 does not force Alchemy. Package is `alchemy`; use current v2 docs. IaC mode supports ordinary app handlers; integrated Effect runtime is optional. Effect application code belongs only in the opt-in [Effect lane](effect-lane.md). See [Cloudflare tooling](cloudflare-tooling.md).

Do not Git-connect Workers that Alchemy owns. Cloudflare would deploy one script and skip Alchemy state/bindings.

Agents do not deploy. They push Git. Staging/prod credentials stay in GitHub environments.

## Redis Does Not Belong

Use KV, Workers rate limiting bindings, or Durable Objects. No external Redis for default rate limiting.

## Drizzle v1 Is Not Client Default Yet

Stay on latest patched 0.4x until `drizzle-orm` latest is 1.x **and** a migration plan exists. No drive-by RC upgrades.

## Stale pnpm Metadata Can Hide Security Fixes

`pnpm update`, `dedupe` and even an override can keep an old in-range transitive version (2026-10: `solid-js` 1.9.14 → vulnerable `seroval`) when pnpm's cached registry metadata predates the fix. Re-audit after every upgrade. If a patched version exists but will not resolve, delete that package's file under pnpm's `metadata-*` cache directory and remove and re-add the direct dependency that pulls it in. Delete an override once the lockfile resolves the fix without it.

## Auth/RPC/ORM Security Updates Are Not Optional

Better Auth, ORPC, and Drizzle need automated dependency monitoring plus `pnpm audit --audit-level high`. Majors require explicit review.

## French Docs Are Not Second Law

Translate prose only. Keep slugs, package names, commands, and contracts aligned with English source. When FR drifts, English wins.
