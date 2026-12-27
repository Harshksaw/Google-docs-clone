# Submission

| Item | Where |
|---|---|
| Live app | https://folio-inky-seven.vercel.app |
| Walkthrough video | `VIDEO_URL.txt` (`TODO: add the link`) |
| Setup and run instructions | `README.md` |
| Architecture note | `ARCHITECTURE.md` |
| AI workflow note | `AI_WORKFLOW.md` |
| Source code | `app/`, `components/`, `lib/`, `proxy.ts`, `scripts/`, and the configuration files in this folder |
| Database migration | `supabase/migrations/0001_init.sql` |
| Automated tests | `tests/` (run with `npm test`) |
| Deployment configuration | `vercel.json`, `.env.example` |

## Test accounts

On the sign-in page, under "Or try a demo account", choose one. No password is needed:

- **Maya Chen** (`maya@example.com`) owns the sample document "Team offsite plan"
- **Leo Martins** (`leo@example.com`) can edit it
- **Priya Nair** (`priya@example.com`) can only view it

Use a private window to be two people at once. You can also create your own account with any email address.

## Status

**Working end to end:** sign-up, sign-in and sign-out; creating, renaming, editing, formatting, autosaving, reopening and deleting documents; importing `.txt`, `.md` and `.docx`; sharing as editor or viewer, changing roles and removing access; protection against overwriting someone else's changes.

**Incomplete by choice:** changes from other people appear when you return to the tab, not live. No email invitations. Images and tables are dropped on import, with a notice.

**Next 2 to 4 hours:** version history, then live "newer version" notices, then invitations.
