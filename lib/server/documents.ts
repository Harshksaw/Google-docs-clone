import "server-only";
import { z } from "zod";
import type { createClient } from "./supabase";
import { HttpError, fromDatabaseError, notFound } from "./errors";
import type { DocumentSummary, FullDocument, Role, Share, ShareRole } from "@/lib/api";
import { cleanHtml } from "./html";

// Every query runs as the signed-in user, so row-level security decides what
// they can see and change. A refused update or delete does not raise: it simply
// matches zero rows, so every write below checks what came back.

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const documentId = z.uuid({ message: "This document does not exist, or you do not have access to it." });
export const title = z
  .string({ message: "Enter a title." })
  .trim()
  .min(1, "Enter a title.")
  .max(200, "Use at most 200 characters for the title.");

const SUMMARY_COLUMNS =
  "id, title, updated_at, owner_id, owner:profiles!documents_owner_id_fkey(id, name), editor:profiles!documents_updated_by_fkey(name), shares(user_id, role)";

type SummaryRow = {
  id: string;
  title: string;
  updated_at: string;
  owner_id: string;
  owner: { id: string; name: string } | null;
  editor: { name: string } | null;
  shares: { user_id: string; role: "viewer" | "editor" }[];
};

function check<T>(result: { data: T; error: { code?: string; message?: string } | null }): T {
  if (result.error) throw fromDatabaseError(result.error) ?? new Error(result.error.message);
  return result.data;
}

/** The owner's role is owner; anyone else has the one share row they can see. */
function roleOf(row: Pick<SummaryRow, "owner_id" | "shares">, userId: string): Role | null {
  if (row.owner_id === userId) return "owner";
  return row.shares.find((share) => share.user_id === userId)?.role ?? null;
}

function toSummary(row: SummaryRow, userId: string): DocumentSummary {
  return {
    id: row.id,
    title: row.title,
    role: roleOf(row, userId) ?? "viewer",
    owner: { id: row.owner_id, name: row.owner?.name ?? "Unknown" },
    updatedAt: row.updated_at,
    updatedBy: row.editor?.name ?? null,
  };
}

/** Documents the user owns or that are shared with them, most recently edited first. */
export async function listDocuments(supabase: Supabase, userId: string): Promise<DocumentSummary[]> {
  const rows = check(
    await supabase.from("documents").select(SUMMARY_COLUMNS).order("updated_at", { ascending: false }),
  ) as unknown as SummaryRow[];
  return rows.map((row) => toSummary(row, userId));
}

export async function getSummary(supabase: Supabase, userId: string, id: string): Promise<DocumentSummary | null> {
  const row = check(
    await supabase.from("documents").select(SUMMARY_COLUMNS).eq("id", id).maybeSingle(),
  ) as unknown as SummaryRow | null;
  return row ? toSummary(row, userId) : null;
}

export const MAX_CONTENT_LENGTH = 1_000_000;

/** Cleans HTML to the editor's allowlist and checks it fits the column. */
function cleanContent(html: string): string {
  const cleaned = cleanHtml(html);
  if (cleaned.length > MAX_CONTENT_LENGTH) {
    throw new HttpError(413, "too_large", "This document is too long to save. Split it into smaller documents.");
  }
  return cleaned;
}

/** The whole document, for the editor. Null means it does not exist or is not shared with the user. */
export async function getDocument(supabase: Supabase, userId: string, id: string): Promise<FullDocument | null> {
  const row = check(
    await supabase.from("documents").select(`${SUMMARY_COLUMNS}, content, version`).eq("id", id).maybeSingle(),
  ) as unknown as (SummaryRow & { content: string; version: number }) | null;
  return row ? { ...toSummary(row, userId), content: row.content, version: row.version } : null;
}

/**
 * Saves content only if nobody has saved since baseVersion. When no row changes,
 * reads the document again to say why: someone else saved first (409), the user
 * can only view it (403), or it is gone or no longer shared with them (404).
 */
export async function saveContent(supabase: Supabase, userId: string, id: string, content: string, baseVersion: number) {
  const rows = check(
    await supabase
      .from("documents")
      .update({ content: cleanContent(content) })
      .eq("id", id)
      .eq("version", baseVersion)
      .select("version"),
  ) as { version: number }[] | null;
  if (rows && rows.length > 0) return { version: rows[0].version };

  const latest = await getDocument(supabase, userId, id);
  if (!latest) throw new HttpError(404, "not_found", "This document was deleted, or you no longer have access to it.");
  if (latest.role === "viewer") throw new HttpError(403, "forbidden", "You can now only view this document.");
  const { data: author } = await supabase.from("documents").select("updated_by").eq("id", id).maybeSingle();
  const message =
    author?.updated_by === userId
      ? "You saved a newer version in another tab or window."
      : `${latest.updatedBy ?? "Someone else"} saved a newer version while you were editing.`;
  throw new HttpError(409, "conflict", message);
}

export async function createDocument(supabase: Supabase, userId: string, input: { title?: string; content?: string }) {
  const values: { title?: string; content?: string } = input.title === undefined ? {} : { title: title.parse(input.title) };
  if (input.content !== undefined) values.content = cleanContent(input.content);
  const row = check(await supabase.from("documents").insert(values).select(SUMMARY_COLUMNS).single());
  return toSummary(row as unknown as SummaryRow, userId);
}

/** Explains why a write matched zero rows: not visible at all, or visible with too little access. */
async function refusal(supabase: Supabase, userId: string, id: string, need: "edit" | "delete"): Promise<HttpError> {
  const summary = await getSummary(supabase, userId, id);
  if (!summary) return notFound();
  return need === "edit"
    ? new HttpError(403, "forbidden", "You can view this document but not edit it.")
    : new HttpError(403, "forbidden", "Only the owner can delete this document.");
}

export async function renameDocument(supabase: Supabase, userId: string, id: string, newTitle: string) {
  const rows = check(
    await supabase.from("documents").update({ title: title.parse(newTitle) }).eq("id", id).select(SUMMARY_COLUMNS),
  ) as unknown as SummaryRow[];
  if (rows.length === 0) throw await refusal(supabase, userId, id, "edit");
  return toSummary(rows[0], userId);
}

export async function deleteDocument(supabase: Supabase, userId: string, id: string): Promise<void> {
  const rows = check(await supabase.from("documents").delete().eq("id", id).select("id")) ?? [];
  if (rows.length === 0) throw await refusal(supabase, userId, id, "delete");
}

// Sharing. Only the owner can see the full list or change it; the database
// function share_document is the only way to grant access.

export const shareRole = z.enum(["viewer", "editor"], { message: "Choose Can edit or Can view." });
export const shareEmail = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

type ShareRow = { user_id: string; role: ShareRole; person: { id: string; name: string; email: string } | null };

async function requireOwner(supabase: Supabase, userId: string, id: string) {
  const summary = await getSummary(supabase, userId, id);
  if (!summary) throw notFound();
  if (summary.role !== "owner") throw new HttpError(403, "forbidden", "Only the owner can manage sharing.");
}

export async function listShares(supabase: Supabase, userId: string, id: string): Promise<Share[]> {
  await requireOwner(supabase, userId, id);
  const rows = check(
    await supabase
      .from("shares")
      .select("user_id, role, person:profiles!shares_user_id_fkey(id, name, email)")
      .eq("document_id", id)
      .order("created_at"),
  ) as unknown as ShareRow[];
  return rows.map((row) => ({
    id: row.user_id,
    role: row.role,
    name: row.person?.name ?? "Unknown",
    email: row.person?.email ?? "",
  }));
}

/** Grants access, or changes the role of someone who already has it. */
export async function shareDocument(supabase: Supabase, userId: string, id: string, email: string, role: ShareRole) {
  const { error } = await supabase.rpc("share_document", {
    doc: id,
    share_email: shareEmail.parse(email),
    share_role: shareRole.parse(role),
  });
  if (error) {
    if (error.message.includes("not_owner")) {
      throw new HttpError(403, "forbidden", "Only the owner can manage sharing.");
    }
    if (error.message.includes("unknown_user")) {
      throw new HttpError(
        404,
        "unknown_user",
        "Nobody has a Folio account with that email. Ask them to sign up first, then share again.",
      );
    }
    if (error.message.includes("already_owner")) {
      throw new HttpError(400, "already_owner", "You own this document, so you already have access.");
    }
    throw fromDatabaseError(error) ?? new Error(error.message);
  }
  return listShares(supabase, userId, id);
}

export async function removeShare(supabase: Supabase, userId: string, id: string, personId: string) {
  const rows = check(
    await supabase.from("shares").delete().eq("document_id", id).eq("user_id", personId).select("user_id"),
  ) ?? [];
  if (rows.length === 0) {
    await requireOwner(supabase, userId, id);
    throw new HttpError(404, "not_found", "That person no longer has access.");
  }
}
