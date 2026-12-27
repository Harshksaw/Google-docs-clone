# AI workflow note

> **Draft.** Sections marked `TODO` need answers only the author can give. Remove this line and the markers before submitting.

## Tools

- **Claude, in a Claude project:** compared the stacks, planned the design in `CONTEXT.md`, tested the database rules on a local Supabase stack, and built the earlier Express version used as a reference.
- **Claude Code and Antigravity:** built this Next.js version step by step from that plan.
- `TODO: anything else you used, or delete this line`

## Where AI sped things up

`TODO: in your words. How long did you spend in total, and where did your own time go?`

## What was changed or rejected

Problems found while building and checking this version, and how they were resolved:

- **Next.js 16 defaults to `cacheComponents`.** It broke per-user pages and would have made "not your document" pages answer 200 instead of 404. Turned off, with a comment in `next.config.ts`.
- **The first create route read the request body twice,** which fails at runtime. Caught while fixing nearby type errors.
- **`.env.local` held duplicate keys.** Placeholder values from `.env.example` sat above the real ones, and everything worked only because the last value wins. Cleaned up.
- **The first Vercel deploy failed** ("Output Directory public is empty") because the project had no framework set. Fixed with `vercel.json`.
- **The import notice never appeared in development.** React runs effects twice there, and the second run wiped the warnings the first had read. Fixed so a refresh still does not repeat it.
- **A conflict caused by your own other tab named you as the other person.** It now says "You saved a newer version in another tab or window."
- **The share dialog focused its Close button** instead of the email field. Fixed.
- **Removed from the reference:** the share dialog's list of suggested people, which with real accounts would reveal everyone's email.
- **Limit found, not fixed:** a `.docx` made by macOS TextEdit has no Word styles, so its headings and lists import as plain paragraphs. Files from Word or Google Docs keep them.

`TODO: what YOU changed, questioned or rejected after reviewing the code and using the app. This is the part reviewers care about most, so be specific.`

## How it was checked

- **60 automated tests,** including 46 for the database rules covering every role and action. Removing the version check, restricting the editor policy to owners, or loosening it to viewers each made tests fail, then the migration was restored.
- **A live check against the real Supabase project** through its API: signed-out access refused, strangers see nothing, viewers cannot edit or share, stale saves refused, clients cannot set the version.
- **Browser checks** with two users at once, locally and on the live site: formatting surviving a refresh, going offline and back, editor and viewer rights, removed access giving a real 404, both conflict choices, importing real `.txt`, `.md` and `.docx` files and refusing a PDF, phone width and keyboard use.

Done by me:

`TODO: what you checked yourself, such as reading particular files, using the live app, or trying your own .docx files`
