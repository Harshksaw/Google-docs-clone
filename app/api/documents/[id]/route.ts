import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { deleteDocument, documentId, getDocument, renameDocument, title } from "@/lib/server/documents";
import { notFound, readJson, respond } from "@/lib/server/errors";

type Context = RouteContext<"/api/documents/[id]">;

export function GET(_request: Request, context: Context) {
  return respond(async () => {
    const { user, supabase } = await requireApiUser();
    const id = documentId.parse((await context.params).id);
    const document = await getDocument(supabase, user.id, id);
    if (!document) throw notFound();
    return NextResponse.json(document);
  });
}

const renameBody = z.object({ title }).strict();

/** Renames a document. Owners and editors only; renaming does not change the version. */
export function PATCH(request: Request, context: Context) {
  return respond(async () => {
    const { user, supabase } = await requireApiUser();
    const id = documentId.parse((await context.params).id);
    const input = renameBody.parse(await readJson(request));
    return NextResponse.json(await renameDocument(supabase, user.id, id, input.title));
  });
}

/** Deletes a document for everyone. Owner only. */
export function DELETE(_request: Request, context: Context) {
  return respond(async () => {
    const { user, supabase } = await requireApiUser();
    const id = documentId.parse((await context.params).id);
    await deleteDocument(supabase, user.id, id);
    return new NextResponse(null, { status: 204 });
  });
}
