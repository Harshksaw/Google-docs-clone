import "server-only";
import { z } from "zod";
import type { createClient } from "./supabase";
import { HttpError, fromDatabaseError, notFound } from "./errors";
import type { DocumentSummary, Role } from "@/lib/api";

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

export async function createDocument(supabase: Supabase, userId: string, input: { title?: string }) {
  const values: { title?: string } = input.title === undefined ? {} : { title: title.parse(input.title) };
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
