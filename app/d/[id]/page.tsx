import { notFound } from "next/navigation";
import { requireUser } from "@/lib/server/auth";
import { createClient } from "@/lib/server/supabase";
import { documentId, getDocument } from "@/lib/server/documents";
import { DocumentEditor } from "@/components/DocumentEditor";

export default async function DocumentPage({ params }: PageProps<"/d/[id]">) {
  const user = await requireUser();
  const parsed = documentId.safeParse((await params).id);
  // A document that does not exist and one that is not shared with you look the same.
  const document = parsed.success ? await getDocument(await createClient(), user.id, parsed.data) : null;
  if (!document) notFound();

  // A changed role needs a fresh editor, because it decides what is editable.
  return <DocumentEditor key={`${document.id}:${document.role}`} user={user} initial={document} />;
}

export async function generateMetadata({ params }: PageProps<"/d/[id]">) {
  const parsed = documentId.safeParse((await params).id);
  if (!parsed.success) return { title: "Not found · Folio" };
  const user = await requireUser();
  const document = await getDocument(await createClient(), user.id, parsed.data);
  return { title: document ? `${document.title} · Folio` : "Not found · Folio" };
}
