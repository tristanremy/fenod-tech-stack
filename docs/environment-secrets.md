---
title: "Environment and Secrets"
description: "Secret ownership, runtime injection, validation, and leak prevention."
verified: 2026-09
---

## Default path

```txt
Local:    Deadbolt `dev` vault → ignored .dev.vars / .env
Deployed: Cloudflare Worker secrets (wrangler secret put)
CI:       protected GitHub environment secrets
```

- Restore with `deadbolt get <repo>/.dev.vars --output .dev.vars`; save a change with `deadbolt set <repo>/.dev.vars file=.dev.vars`.
- Development secrets only: every device in the vault can read and change everything, and deleted items stay recoverable.
- `.dev.vars` is allowed only when ignored and never committed.
- Use Worker secrets for sensitive runtime values. Keep non-secret configuration in `wrangler.jsonc` `vars`.
- Do not fetch a vault on each request. Do not use Varlock by default.

## Validation

Validate runtime configuration with **Zod 4** at the boundary. Keep the schema small and explicit. Zod validates configuration; it does not store or distribute secrets.

## Leak prevention

Use one local/CI scanner: `gitleaks git --staged`. Enable GitHub push protection when it is available. A detected secret must be rotated; deleting it from a later commit is not remediation.

## Tool choices

| Need | Default | Not a default |
| --- | --- | --- |
| Local secret files | Deadbolt `dev` vault | Infisical, Bitwarden Secrets Manager, Doppler, 1Password, Dotenvx |
| Worker runtime secret | Cloudflare Worker secret | vault request per Worker request |
| Typed validation | Zod | Varlock, T3 Env for small schemas |
| Shared account secret | Evaluate Cloudflare Secrets Store | adopt before service support is confirmed |
| Schema, log redaction, response leak checks | Varlock only with a written trigger | replace Deadbolt or Worker secrets |

## Varlock trigger

Evaluate Varlock only when an application has all of these: a large typed configuration surface, several environments with complex resolution, and a demonstrated need for runtime response/log redaction beyond the scanner and app controls. Its Cloudflare integration requires `varlock-wrangler`. Inventory vars and secrets separately before deployment and verify the result afterwards: do not assume schema omission removes a secret. In the [pinned S5 pilot](s5-cloudflare-pilot.md), an undeclared secret survived wrapper redeployment and required explicitly approved deletion. The pilot remains partial; it does not change the default.

## Upgrade policy

- Stay on stable Zod 4.x; the lockfile records the tested version. Treat a Zod major as a dedicated change.
- Evaluate Vitest majors in a dedicated change and run its migration checks.
- Evaluate pnpm 12 in a dedicated branch. Do not depend on npm `latest` to select its release channel.
- Typecheck with stable TypeScript 7 `tsc`. Keep the TypeScript 6 API alias only while a tool still imports `typescript` (see Gotchas).
- Treat `pnpm audit` findings as tracked work. Do not suppress the Drizzle Kit transitive esbuild finding without a verified upstream fix or tested override.
