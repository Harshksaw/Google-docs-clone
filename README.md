# Folio

A lightweight collaborative document editor. Create, edit and format documents, import files, and share them with other people as editors or viewers.

**Live app:** https://folio-inky-seven.vercel.app

One promise drives the scope: **when two people work on the same document, nobody loses work and nobody sees what they should not.**

## Try it in two minutes

1. Open the live app and choose **Maya Chen** under "Or try a demo account". Maya owns "Team offsite plan".
2. Open a private window and choose **Leo Martins** (can edit it) or **Priya Nair** (can only view it).
3. As Maya, open the document, press **Share**, and change Priya to "Can edit" or remove Leo. Their next refresh shows the change.
4. Edit the same document as Maya and Leo at once. The second save is refused and offers "Save mine as a copy" or "Load the latest". Nobody's text is lost.
5. Back on the document list, use **Import file** with a `.txt`, `.md` or `.docx` file.

You can also create your own account with any email address.

## Features

- **Documents:** create, rename, edit, delete (owner only). Owned and shared documents are listed separately.
- **Editor:** bold, italic, underline, headings 1 to 3, bulleted and numbered lists, undo and redo, keyboard shortcuts.
- **Autosave** about a second after you stop typing, with a visible status. Failed saves retry on their own, so going offline loses nothing.
- **Conflict protection:** a save based on an old version is refused, never silently applied.
- **Sharing** by email with an existing account, as editor or viewer. The owner can change roles or remove access.
- **Import:** `.txt`, `.md` and `.docx` files up to 2 MB become new documents. Images are left out and tables become paragraphs, and the app tells you when that happens. Other file types, empty, damaged, non-UTF-8 and oversized files are refused with a specific message.

## Run it locally

You need **Node.js 22.12 or newer** and a free **Supabase** project.

```bash
npm install
cp .env.example .env.local      # then fill in the four values, see below
```

1. **Create the database.** Either run `supabase/migrations/0001_init.sql` in the Supabase SQL editor, or with the Supabase CLI: `supabase link --project-ref <ref>` and `supabase db push`.
2. **Turn off email confirmation** (Authentication, Sign In / Providers, Email, "Confirm email"), so new accounts can sign in at once.
3. **Fill in `.env.local`:**

   | Name | Where to find it |
   |---|---|
   | `SUPABASE_URL` | Project settings, API: the project URL |
   | `SUPABASE_PUBLISHABLE_KEY` | Project settings, API keys: the publishable key |
   | `DEMO_PASSWORD` | Any password of 8 or more characters, shared by the demo accounts |
   | `SUPABASE_SECRET_KEY` | Project settings, API keys: a secret key. Used only by the seed script. Never deploy it |

4. **Create the demo accounts and sample document:** `npm run seed`. Running it again is harmless.
5. **Start the app:** `npm run dev`, then open http://localhost:3000.

## Tests

```bash
npm test
```

60 tests, no Docker or network needed:

- **Database rules** (`tests/db/`, 46 tests): the real migration runs in PGlite, an in-process Postgres, with small stand-ins for Supabase's auth schema and roles. Every action is tried as owner, editor, viewer, stranger and signed-out visitor, plus stale saves, faked versions and ownership takeover.
- **Autosaver** (`tests/autosaver.test.ts`): saves only the latest text, one save at a time, retries after a network failure, stops on a conflict.
- **Import and HTML cleaning** (`tests/importer.test.ts`, `tests/html.test.ts`): each file type, each rejection, and script removal.

To see the database tests catch real faults, remove the version increment in `private.touch_document()` or the editor clause of the "owners and editors edit" policy, and run `npm test` again.

## Deploy to Vercel

```bash
vercel link
vercel env add SUPABASE_URL production
vercel env add SUPABASE_PUBLISHABLE_KEY production
vercel env add DEMO_PASSWORD production
vercel deploy --prod
```

Do not add `SUPABASE_SECRET_KEY` to Vercel. The app never uses it.

## Known limits

- Changes from other people appear when you return to the tab or reload, not live.
- Email confirmation is off, so an account does not prove its owner controls the address.
- Sharing works only with people who already have an account. There are no email invitations.
- Free Supabase projects may be paused after a period without activity. Open the app shortly before reviewing.

More in [ARCHITECTURE.md](ARCHITECTURE.md), [AI_WORKFLOW.md](AI_WORKFLOW.md) and [SUBMISSION.md](SUBMISSION.md).
