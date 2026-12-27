// The demo accounts created by scripts/seed.mjs. They share DEMO_PASSWORD,
// which stays on the server: the sign-in page only ever sends an email.
export const DEMO_USERS = [
  { email: "maya@example.com", name: "Maya Chen", note: "Owns “Team offsite plan”" },
  { email: "leo@example.com", name: "Leo Martins", note: "Can edit it" },
  { email: "priya@example.com", name: "Priya Nair", note: "Can only view it" },
] as const;

export type DemoEmail = (typeof DEMO_USERS)[number]["email"];

export function isDemoEmail(email: string): email is DemoEmail {
  return DEMO_USERS.some((user) => user.email === email);
}
