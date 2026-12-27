// Runs the real migration in PGlite (Postgres compiled to WASM, in-process) with
// small stand-ins for the parts of Supabase it relies on. No Docker needed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";

export const MIGRATION = readFileSync(
  join(__dirname, "../../supabase/migrations/0001_init.sql"),
  "utf8",
);

// What a fresh Supabase project already has before our migration runs:
// the anon/authenticated roles, an auth schema with users and auth.uid(),
// and default grants that give both roles everything in "public".
// Our migration must take those defaults away, so the stand-in keeps them.
const SUPABASE_STANDIN = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;

  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text not null unique,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
  $$;

  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`;

type Account = { id: string; email: string };
export type Who = Account | "anon";

/** A database with the migration applied and an empty auth.users table. */
export async function createDatabase(migration = MIGRATION): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STANDIN);
  await db.exec(migration);
  return db;
}

/** Signs up an account the way Supabase Auth would: a row in auth.users. */
export async function signUp(db: PGlite, email: string, name?: string): Promise<Account> {
  const meta = name ? JSON.stringify({ name }) : "{}";
  const { rows } = await db.query<{ id: string }>(
    "insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id",
    [email, meta],
  );
  return { id: rows[0].id, email };
}

/**
 * Runs fn with the privileges of a signed-in user (role "authenticated" and a JWT
 * whose sub is their id) or a signed-out visitor (role "anon"), like PostgREST does.
 * The transaction is committed, so effects are visible to later calls.
 */
export async function as<T>(db: PGlite, who: Who, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    if (who === "anon") {
      await tx.exec("set local role anon");
      await tx.query("select set_config('request.jwt.claims', '', true)");
    } else {
      await tx.exec("set local role authenticated");
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: who.id, role: "authenticated" }),
      ]);
    }
    return fn(tx);
  });
}

/** Runs one statement as `who` and returns the rows it produced. */
export async function run<R = Record<string, unknown>>(
  db: PGlite,
  who: Who,
  sql: string,
  params: unknown[] = [],
): Promise<R[]> {
  return as(db, who, async (tx) => (await tx.query<R>(sql, params)).rows);
}

/** Like run(), but expects Postgres to raise; returns the error message. */
export async function failsAs(db: PGlite, who: Who, sql: string, params: unknown[] = []): Promise<string> {
  try {
    await run(db, who, sql, params);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error(`Expected this to fail but it succeeded: ${sql}`);
}

/**
 * The demo world from CONTEXT.md: Maya owns "Team offsite plan", Leo can edit it,
 * Priya can only view it, and Sam is a stranger with no access.
 */
export async function seedDemo(db: PGlite) {
  const users = {
    maya: await signUp(db, "maya@example.com", "Maya Chen"),
    leo: await signUp(db, "Leo@Example.com", "Leo Martins"),
    priya: await signUp(db, "priya@example.com", "Priya Nair"),
    sam: await signUp(db, "sam@example.com", "Sam Stranger"),
  };
  const docId = await as(db, users.maya, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      "insert into public.documents (title, content) values ('Team offsite plan', '<p>Agenda</p>') returning id",
    );
    const id = rows[0].id;
    await tx.query("select public.share_document($1, 'leo@example.com', 'editor')", [id]);
    await tx.query("select public.share_document($1, 'priya@example.com', 'viewer')", [id]);
    return id;
  });
  return { users, docId };
}
