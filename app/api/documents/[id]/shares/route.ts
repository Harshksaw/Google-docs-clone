import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { documentId, listShares, shareDocument, shareEmail, shareRole } from "@/lib/server/documents";
import { readJson, respond } from "@/lib/server/errors";

type Context = RouteContext<"/api/documents/[id]/shares">;

/** The people a document is shared with. Owner only. */
export function GET(_request: Request, context: Context) {
  return respond(async () => {
    const { user, supabase } = await requireApiUser();
    const id = documentId.parse((await context.params).id);
    return NextResponse.json(await listShares(supabase, user.id, id));
  });
}

const body = z.object({ email: shareEmail, role: shareRole }).strict();

/** Shares with an existing account by email, or changes their role. Owner only. */
export function PUT(request: Request, context: Context) {
  return respond(async () => {
    const { user, supabase } = await requireApiUser();
    const id = documentId.parse((await context.params).id);
    const { email, role } = body.parse(await readJson(request));
    return NextResponse.json(await shareDocument(supabase, user.id, id, email, role));
  });
}
