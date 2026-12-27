// Access rules from CONTEXT.md section 5, checked against the real migration.
//
//            Read  Edit+rename  Share/roles/remove  Delete
//   Owner    yes   yes          yes                 yes
//   Editor   yes   yes          no                  no
//   Viewer   yes   no           no                  no
//   Others   no    no           no                  no
//
// Refused edits and deletes do not raise: row-level security matches zero rows.
// Missing grants (anon, protected columns) do raise "permission denied".
import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createDatabase, failsAs, run, seedDemo, signUp, type Who } from "./harness";

type Account = Exclude<Who, "anon">;

let db: PGlite;
let docId: string;
let maya: Account;
let leo: Account;
let priya: Account;
let sam: Account;

beforeEach(async () => {
  db = await createDatabase();
  const seeded = await seedDemo(db);
  docId = seeded.docId;
  ({ maya, leo, priya, sam } = seeded.users);
});

const readDoc = (who: Who) =>
  run<{ id: string; title: string; content: string; version: number }>(
    db,
    who,
    "select id, title, content, version from public.documents where id = $1",
    [docId],
  );

const saveContent = (who: Who, content: string, baseVersion: number) =>
  run<{ version: number }>(
    db,
    who,
    "update public.documents set content = $2 where id = $1 and version = $3 returning version",
    [docId, content, baseVersion],
  );

/** Reads the document bypassing RLS, to see what really happened. */
const truth = async () =>
  (
    await db.query<{ title: string; content: string; version: number; updated_by: string }>(
      "select title, content, version, updated_by from public.documents where id = $1",
      [docId],
    )
  ).rows[0];

const shareRows = async () =>
  (
    await db.query<{ user_id: string; role: string }>(
      "select user_id, role from public.shares where document_id = $1 order by role",
      [docId],
    )
  ).rows;

describe("profiles", () => {
  it("are created on sign-up with a lower-cased email and a name", async () => {
    const { rows } = await db.query("select name, email from public.profiles where id = $1", [leo.id]);
    expect(rows[0]).toEqual({ name: "Leo Martins", email: "leo@example.com" });
  });

  it("fall back to the email's local part when no name is given", async () => {
    const noName = await signUp(db, "nameless@example.com");
    const { rows } = await db.query<{ name: string }>("select name from public.profiles where id = $1", [noName.id]);
    expect(rows[0].name).toBe("nameless");
  });

  it("are visible only to yourself and people you share a document with", async () => {
    const seenBy = async (who: Account) =>
      (await run<{ email: string }>(db, who, "select email from public.profiles order by email")).map((r) => r.email);

    expect(await seenBy(maya)).toEqual(["leo@example.com", "maya@example.com", "priya@example.com"]);
    expect(await seenBy(priya)).toEqual(["leo@example.com", "maya@example.com", "priya@example.com"]);
    expect(await seenBy(sam)).toEqual(["sam@example.com"]);
  });

  it("are hidden from signed-out visitors", async () => {
    expect(await failsAs(db, "anon", "select * from public.profiles")).toMatch(/permission denied/);
  });

  it("cannot be edited by users", async () => {
    expect(await failsAs(db, sam, "update public.profiles set name = 'x' where id = $1", [sam.id])).toMatch(
      /permission denied/,
    );
  });
});

describe("read", () => {
  it.each([
    ["owner", () => maya],
    ["editor", () => leo],
    ["viewer", () => priya],
  ])("%s can read the document", async (_role, who) => {
    const rows = await readDoc(who());
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe("Team offsite plan");
  });

  it("a stranger gets no rows, the same as a document that does not exist", async () => {
    expect(await readDoc(sam)).toEqual([]);
  });

  it("a signed-out visitor is refused", async () => {
    expect(await failsAs(db, "anon", "select * from public.documents")).toMatch(/permission denied/);
  });

  it("the document list holds only owned and shared documents", async () => {
    await run(db, sam, "insert into public.documents (title) values ('Sam private')");
    const titles = async (who: Account) =>
      (await run<{ title: string }>(db, who, "select title from public.documents order by title")).map((r) => r.title);
    expect(await titles(leo)).toEqual(["Team offsite plan"]);
    expect(await titles(sam)).toEqual(["Sam private"]);
  });
});

describe("create", () => {
  it("a new document belongs to its creator and RETURNING works", async () => {
    const rows = await run(db, sam, "insert into public.documents default values returning owner_id, title, version");
    expect(rows).toEqual([{ owner_id: sam.id, title: "Untitled document", version: 1 }]);
  });

  it("nobody can create a document owned by someone else", async () => {
    expect(
      await failsAs(db, sam, "insert into public.documents (owner_id, title) values ($1, 'x')", [maya.id]),
    ).toMatch(/permission denied/);
  });

  it("signed-out visitors cannot create documents", async () => {
    expect(await failsAs(db, "anon", "insert into public.documents (title) values ('x')")).toMatch(
      /permission denied/,
    );
  });

  it("titles and content are length-checked", async () => {
    expect(await failsAs(db, sam, "insert into public.documents (title) values ('')")).toMatch(/check constraint/);
    expect(await failsAs(db, sam, "insert into public.documents (title) values (repeat('a', 201))")).toMatch(
      /check constraint/,
    );
    expect(await failsAs(db, sam, "insert into public.documents (content) values (repeat('a', 1000001))")).toMatch(
      /check constraint/,
    );
  });
});

describe("edit content", () => {
  it.each([
    ["owner", () => maya],
    ["editor", () => leo],
  ])("%s can save, and the database raises the version and records the author", async (_role, who) => {
    expect(await saveContent(who(), "<p>New agenda</p>", 1)).toEqual([{ version: 2 }]);
    expect(await truth()).toMatchObject({ content: "<p>New agenda</p>", version: 2, updated_by: who().id });
  });

  it.each([
    ["viewer", () => priya],
    ["stranger", () => sam],
  ])("%s matches zero rows and changes nothing", async (_role, who) => {
    expect(await saveContent(who(), "<p>Hacked</p>", 1)).toEqual([]);
    expect(await truth()).toMatchObject({ content: "<p>Agenda</p>", version: 1 });
  });

  it("a signed-out visitor is refused", async () => {
    expect(await failsAs(db, "anon", "update public.documents set content = 'x' where id = $1", [docId])).toMatch(
      /permission denied/,
    );
  });

  it("a save based on an old version is refused, never silently applied", async () => {
    expect(await saveContent(leo, "<p>Leo's change</p>", 1)).toEqual([{ version: 2 }]);
    // Maya still has version 1 open.
    expect(await saveContent(maya, "<p>Maya's change</p>", 1)).toEqual([]);
    expect(await truth()).toMatchObject({ content: "<p>Leo's change</p>", version: 2 });
  });

  it("of two saves from the same version, exactly one wins", async () => {
    // PGlite has a single connection, so these run one after the other rather than
    // truly in parallel. Real concurrency was checked on a local Supabase stack.
    const results = await Promise.all([saveContent(maya, "<p>first</p>", 1), saveContent(leo, "<p>second</p>", 1)]);
    expect(results.map((r) => r.length).sort()).toEqual([0, 1]);
    expect((await truth()).version).toBe(2);
  });

  it("the version, owner, author and timestamps cannot be set by the client", async () => {
    for (const sql of [
      "update public.documents set version = 99 where id = $1",
      "update public.documents set owner_id = auth.uid() where id = $1",
      "update public.documents set updated_by = null where id = $1",
      "update public.documents set created_at = now() where id = $1",
    ]) {
      expect(await failsAs(db, leo, sql, [docId])).toMatch(/permission denied/);
    }
    expect(await truth()).toMatchObject({ version: 1 });
  });
});

describe("rename", () => {
  const rename = (who: Who) =>
    run(db, who, "update public.documents set title = 'Renamed' where id = $1 returning id", [docId]);

  it.each([
    ["owner", () => maya],
    ["editor", () => leo],
  ])("%s can rename, and the version does not change", async (_role, who) => {
    expect(await rename(who())).toHaveLength(1);
    expect(await truth()).toMatchObject({ title: "Renamed", version: 1 });
  });

  it.each([
    ["viewer", () => priya],
    ["stranger", () => sam],
  ])("%s matches zero rows", async (_role, who) => {
    expect(await rename(who())).toEqual([]);
    expect((await truth()).title).toBe("Team offsite plan");
  });
});

describe("delete", () => {
  const remove = (who: Who) => run(db, who, "delete from public.documents where id = $1 returning id", [docId]);

  it.each([
    ["editor", () => leo],
    ["viewer", () => priya],
    ["stranger", () => sam],
  ])("%s matches zero rows", async (_role, who) => {
    expect(await remove(who())).toEqual([]);
    expect(await truth()).toBeDefined();
  });

  it("a signed-out visitor is refused", async () => {
    expect(await failsAs(db, "anon", "delete from public.documents where id = $1", [docId])).toMatch(
      /permission denied/,
    );
  });

  it("the owner can delete, and the shares go with it", async () => {
    expect(await remove(maya)).toHaveLength(1);
    expect(await truth()).toBeUndefined();
    expect(await shareRows()).toEqual([]);
  });
});

describe("sharing", () => {
  const share = (who: Who, email: string, role: string) =>
    run(db, who, "select public.share_document($1, $2, $3)", [docId, email, role]);
  const failsToShare = (who: Who, email: string, role: string) =>
    failsAs(db, who, "select public.share_document($1, $2, $3)", [docId, email, role]);

  it("the owner can share by email, ignoring case and spaces", async () => {
    await share(maya, "  SAM@example.com ", "viewer");
    expect(await readDoc(sam)).toHaveLength(1);
  });

  it("the owner can change a role, and the new role applies at once", async () => {
    await share(maya, "priya@example.com", "editor");
    expect(await saveContent(priya, "<p>Priya edits</p>", 1)).toEqual([{ version: 2 }]);
  });

  it.each([
    ["editor", () => leo],
    ["viewer", () => priya],
    ["stranger", () => sam],
  ])("%s cannot share (not_owner)", async (_role, who) => {
    expect(await failsToShare(who(), "sam@example.com", "editor")).toMatch(/not_owner/);
  });

  it("nobody can grant themselves a role", async () => {
    expect(await failsToShare(priya, "priya@example.com", "editor")).toMatch(/not_owner/);
    expect(await failsAs(db, priya, "update public.shares set role = 'editor' where user_id = auth.uid()")).toMatch(
      /permission denied/,
    );
    expect(
      await failsAs(
        db,
        sam,
        "insert into public.shares (document_id, user_id, role) values ($1, auth.uid(), 'editor')",
        [docId],
      ),
    ).toMatch(/permission denied/);
  });

  it("signed-out visitors cannot call the share function", async () => {
    expect(await failsToShare("anon", "sam@example.com", "editor")).toMatch(/permission denied/);
  });

  it("reports unknown accounts and sharing with yourself", async () => {
    expect(await failsToShare(maya, "nobody@example.com", "viewer")).toMatch(/unknown_user/);
    expect(await failsToShare(maya, "maya@example.com", "viewer")).toMatch(/already_owner/);
  });

  it("only viewer and editor are valid roles", async () => {
    expect(await failsToShare(maya, "sam@example.com", "owner")).toMatch(/check constraint/);
  });

  it("the owner sees every share; others see only their own", async () => {
    const seenBy = async (who: Account) =>
      (await run<{ user_id: string }>(db, who, "select user_id from public.shares order by role")).map(
        (r) => r.user_id,
      );
    expect(await seenBy(maya)).toEqual([leo.id, priya.id]);
    expect(await seenBy(leo)).toEqual([leo.id]);
    expect(await seenBy(sam)).toEqual([]);
  });

  it("the owner can remove access, and that person then gets not found", async () => {
    const removed = await run(
      db,
      maya,
      "delete from public.shares where document_id = $1 and user_id = $2 returning user_id",
      [docId, leo.id],
    );
    expect(removed).toHaveLength(1);
    expect(await readDoc(leo)).toEqual([]);
    expect(await saveContent(leo, "<p>too late</p>", 1)).toEqual([]);
  });

  it.each([
    ["editor", () => leo],
    ["viewer", () => priya],
    ["stranger", () => sam],
  ])("%s cannot remove anyone's access", async (_role, who) => {
    expect(await run(db, who(), "delete from public.shares where document_id = $1 returning user_id", [docId])).toEqual(
      [],
    );
    expect(await shareRows()).toHaveLength(2);
  });
});
