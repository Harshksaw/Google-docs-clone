import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { createDocument } from "@/lib/server/documents";
import { HttpError, respond } from "@/lib/server/errors";

const body = z.object({ title: z.string().optional(), content: z.string().optional() }).strict();

/** Creates a document owned by the signed-in user. */
export function POST(request: Request) {
  return respond(async () => {
    const { user, supabase } = await requireApiUser();
    const text = await request.text();
    let json: unknown = {};
    try {
      if (text) json = JSON.parse(text);
    } catch {
      throw new HttpError(400, "invalid", "The request body must be JSON.");
    }
    const input = body.parse(json);
    const created = await createDocument(supabase, user.id, input);
    return NextResponse.json(created, { status: 201 });
  });
}
