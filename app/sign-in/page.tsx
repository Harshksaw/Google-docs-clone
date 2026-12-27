import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/server/auth";
import { SignInForm } from "@/components/SignInForm";
import { DemoAccounts } from "@/components/DemoAccounts";

export const metadata = { title: "Sign in · Folio" };

export default async function SignInPage() {
  if (await getCurrentUser()) redirect("/");

  return (
    <main className="sign-in">
      <p className="brand">
        <img src="/icon.svg" alt="" width="28" height="28" />
        Folio
      </p>
      <h1>Write together, without the clutter</h1>
      <p className="muted">Sign in to see your documents and the ones shared with you.</p>
      <SignInForm />
      <DemoAccounts />
    </main>
  );
}
