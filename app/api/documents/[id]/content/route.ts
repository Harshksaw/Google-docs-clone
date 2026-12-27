import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { documentId, saveContent } from "@/lib/server/documents";
import { readJson, respond } from "@/lib/server/errors";

const body = z
  .object({
    content: z.string({ message: "Content must be text." }),
    baseVersion: z.number().int().positive(),
  })
  .strict();

/** Saves the editor's content, unless someone else saved since baseVersion. */
export function PUT(request: Request, context: RouteContext<"/api/documents/[id]/content">) {
  return respond(async () => {
    const { user, supabase } = await requireApiUser();
    const id = documentId.parse((await context.params).id);
    const { content, baseVersion } = body.parse(await readJson(request));
    return NextResponse.json(await saveContent(supabase, user.id, id, content, baseVersion));
  });
}
