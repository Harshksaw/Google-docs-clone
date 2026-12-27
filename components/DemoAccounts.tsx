"use client";

import { useActionState } from "react";
import { signInAsDemo, type AuthFormState } from "@/app/sign-in/actions";
import { DEMO_USERS } from "@/lib/demo";
import { Avatar } from "./Avatar";

export function DemoAccounts() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signInAsDemo, {});

  return (
    <section className="demo-accounts" aria-labelledby="demo-heading">
      <h2 id="demo-heading">Or try a demo account</h2>
      <p className="muted">To try sharing, open a second demo account in a private window.</p>
      {state.error && (
        <p className="notice error" role="alert">
          {state.error}
        </p>
      )}
      <form action={action}>
        <ul className="account-list">
          {DEMO_USERS.map((user) => (
            <li key={user.email}>
              <button name="email" value={user.email} disabled={pending}>
                <Avatar user={{ id: user.email, name: user.name }} />
                <span>
                  <strong>{user.name}</strong>
                  <small>{user.note}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </form>
    </section>
  );
}
