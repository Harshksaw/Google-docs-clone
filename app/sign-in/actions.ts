"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/server/supabase";
import { isDemoEmail } from "@/lib/demo";

export type AuthFormState = { error?: string; notice?: string; email?: string };

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100, "Use at most 100 characters for your name."),
  email,
  password: z.string().min(8, "Use at least 8 characters for your password.").max(72, "Use at most 72 characters."),
});

/** Supabase Auth error codes, in words a person can act on. */
function authMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "That email and password do not match an account.";
    case "email_not_confirmed":
      return "Confirm your email address first, using the link we sent you.";
    case "user_already_exists":
    case "email_exists":
      return "An account with this email already exists. Sign in instead.";
    case "weak_password":
      return "Choose a stronger password.";
    case "email_address_invalid":
      return "That email address cannot be used.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Wait a minute and try again.";
    default:
      return "Something went wrong. Check your connection and try again.";
  }
}

const field = (formData: FormData, name: string) => String(formData.get(name) ?? "");

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = signInSchema.safeParse({ email: field(formData, "email"), password: field(formData, "password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message, email: field(formData, "email") };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: authMessage(error.code), email: parsed.data.email };

  redirect("/");
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = signUpSchema.safeParse({
    name: field(formData, "name"),
    email: field(formData, "email"),
    password: field(formData, "password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message, email: field(formData, "email") };

  const { name, ...credentials } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ ...credentials, options: { data: { name } } });
  if (error) return { error: authMessage(error.code), email: credentials.email };

  // With email confirmation on, Supabase returns no session until the link is clicked.
  if (!data.session) {
    return { notice: `Check ${credentials.email} for a link to confirm your account, then sign in.` };
  }
  redirect("/");
}

export async function signInAsDemo(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const demoEmail = field(formData, "email");
  if (!isDemoEmail(demoEmail)) return { error: "That is not a demo account." };
  const password = process.env.DEMO_PASSWORD;
  if (!password) return { error: "Demo accounts are not set up on this server." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: demoEmail, password });
  if (error) {
    return {
      error:
        error.code === "invalid_credentials"
          ? "Demo accounts are not set up yet. Run npm run seed."
          : authMessage(error.code),
    };
  }
  redirect("/");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}
