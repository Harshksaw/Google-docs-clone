import { requireUser } from "@/lib/server/auth";
import { UserMenu } from "@/components/UserMenu";

export default async function HomePage() {
  const user = await requireUser();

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
        <div className="home-heading">
          <h1>Documents</h1>
        </div>
        <section>
          <p className="empty">Signed in as {user.email}. The document list arrives in the next step.</p>
        </section>
      </main>
    </>
  );
}
