import { requireUser } from "@/lib/server/auth";
import { createClient } from "@/lib/server/supabase";
import { listDocuments } from "@/lib/server/documents";
import { UserMenu } from "@/components/UserMenu";
import { DocumentList } from "@/components/DocumentList";

export default async function HomePage() {
  const user = await requireUser();
  const documents = await listDocuments(await createClient(), user.id);

  return (
    <>
      <header className="top-bar">
        <span className="brand">
          <img src="/icon.svg" alt="" width="26" height="26" />
          Folio
        </span>
        <UserMenu user={user} />
      </header>
      <main className="home">
        <DocumentList documents={documents} />
      </main>
    </>
  );
}
