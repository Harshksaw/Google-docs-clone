import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/server/auth";
import { documentId, removeShare } from "@/lib/server/documents";
import { respond } from "@/lib/server/errors";

/** Removes someone's access. Owner only. */
export function DELETE(_request: Request, context: RouteContext<"/api/documents/[id]/shares/[userId]">) {
  return respond(async () => {
    const { user, supabase } = await requireApiUser();
    const params = await context.params;
    const id = documentId.parse(params.id);
    const personId = documentId.parse(params.userId);
    await removeShare(supabase, user.id, id, personId);
    return new NextResponse(null, { status: 204 });
  });
}
