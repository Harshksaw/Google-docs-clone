"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type AuthFormState } from "@/app/sign-in/actions";

type Mode = "sign-in" | "sign-up";

export function SignInForm() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [signInState, signInAction, signingIn] = useActionState<AuthFormState, FormData>(signIn, {});
  const [signUpState, signUpAction, signingUp] = useActionState<AuthFormState, FormData>(signUp, {});
  const state = mode === "sign-in" ? signInState : signUpState;
  const pending = signingIn || signingUp;

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Account">
        {(["sign-in", "sign-up"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mode === tab}
            className={mode === tab ? "tab active" : "tab"}
            onClick={() => setMode(tab)}
          >
            {tab === "sign-in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      {state.error && (
        <p className="notice error" role="alert">
          {state.error}
        </p>
      )}
      {state.notice && (
        <p className="notice" role="status">
          {state.notice}
        </p>
      )}

      <form className="auth-form" action={mode === "sign-in" ? signInAction : signUpAction} key={mode}>
        {mode === "sign-up" && (
          <label>
            Name
            <input name="name" autoComplete="name" required maxLength={100} />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required defaultValue={state.email} />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={mode === "sign-up" ? 8 : undefined}
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          />
          {mode === "sign-up" && <small>At least 8 characters.</small>}
        </label>
        <button className="button primary" disabled={pending}>
          {pending ? "Please wait…" : mode === "sign-in" ? "Sign in" : "Create account"}
        </button>
      </form>
    </>
  );
}
