# Architecture note

## What I optimized for

One promise: **when two people work on the same document, nobody loses work and nobody sees what they should not.** The effort went into saving, access rules and import. Features that would look impressive but weaken that promise were cut.

## Shape

```mermaid
flowchart LR
  B[Browser<br/>React + TipTap] -->|pages, /api, cookies| N[Next.js on Vercel<br/>validate, clean HTML, convert files]
  N -->|acts as the signed-in user| S[Supabase<br/>Auth + Postgres]
  S -->|row-level security<br/>filters every query| N
```

The browser talks only to Next.js, never directly to Supabase. Next.js calls Supabase with the **user's own session**, not an admin key, so the database applies that person's permissions to every query.

| File | Responsibility |
|---|---|
| `supabase/migrations/0001_init.sql` | Tables, row-level security policies, the `share_document` function, version and author triggers |
| `lib/server/documents.ts` | Every document and sharing query, and turning "zero rows changed" into a clear 403, 404 or 409 |
| `lib/server/supabase.ts`, `proxy.ts` | A Supabase client per request from HTTP-only cookies; the proxy refreshes expired sessions |
| `lib/server/html.ts` | The allowlist that all stored HTML passes through |
| `lib/server/importer.ts` | `.txt`, `.md` and `.docx` to HTML |
| `lib/autosaver.ts` | When to save, retry or stop. No React, so it is tested directly |
| `components/DocumentEditor.tsx` | The editor screen |

Three tables: `profiles` (one per account), `documents` (with `owner_id` and `version`) and `shares` (one row per document and person, with a role).

## Key decisions

**Access rules live in the database.** Row-level security decides what each person can read and change, so no API route can forget a check. A refused update matches zero rows instead of raising, so every write checks what came back. Someone without access gets "not found", the same as for a document that does not exist. The price is that rules in SQL need careful testing, which is why the migration has 46 tests in an in-process Postgres.

**Refuse stale saves instead of merging.** Every save names the version it started from, and the update applies only if that is still current. The database, not the client, raises the version, so it cannot be faked. On a conflict the user chooses between keeping a copy and loading the latest. Real-time merging (for example with Yjs) is the better long-term answer but needs a persistent connection layer and far more testing than this timebox allows.

**Store sanitized HTML.** The importers already produce HTML, so one format means one safety check. All content passes the same allowlist on create, save and import. Because a user could write to Supabase directly with their own token and skip that cleaning, content is only ever shown through TipTap, never inserted as raw HTML.

**Share through one database function.** The owner cannot read a stranger's profile, so `share_document` looks up the email, checks ownership and stores the role in one place. Its errors (`not_owner`, `unknown_user`, `already_owner`) map to plain messages.

**Real sign-in plus demo accounts.** Supabase Auth gives real accounts without building them. Three seeded demo accounts let reviewers switch users in one click; their shared password stays on the server.

**Pages render per request.** Next.js 16's `cacheComponents` is off: every page depends on who is signed in, and with it on, a "not yours" document would answer 200 instead of 404.

## What I left out

| Cut | Why |
|---|---|
| Real-time cursors and co-editing | Highest cost and risk. Conflict protection already prevents lost work |
| Email invitations for people without an account | Needs an email service. Sharing works between existing accounts |
| Images and tables in documents | Need file storage and more editor UI. Import says when it drops them |
| Comments, export | Useful, but they do not strengthen the core flow |
| Version history | The first thing to build next, since saves are already versioned |

## What I would build next

1. **Version history.** Saves are already versioned, so keeping old versions is a small step, and it makes every mistake recoverable.
2. **Live "newer version" notices** pushed to open tabs (Supabase Realtime), then real co-editing if people really do edit at the same time.
3. **Invitations** for people without an account, and email confirmation turned back on.

Before real use it would also need rate limits, backups and monitoring.
