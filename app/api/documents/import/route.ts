import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/server/auth";
import { createDocument } from "@/lib/server/documents";
import { HttpError, respond } from "@/lib/server/errors";
import { MAX_UPLOAD_BYTES, importFile } from "@/lib/server/importer";

/** Turns an uploaded .txt, .md or .docx file (up to 2 MB) into a new document. */
export function POST(request: Request) {
  return respond(async () => {
    const { user, supabase } = await requireApiUser();
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "no_file", "Choose a file to import.");
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new HttpError(413, "too_large", "That file is larger than 2 MB. Split it or remove images, then try again.");
    }

    const imported = await importFile(file.name, Buffer.from(await file.arrayBuffer()));
    const document = await createDocument(supabase, user.id, { title: imported.title, content: imported.content });
    return NextResponse.json({ document, warnings: imported.warnings }, { status: 201 });
  });
}
