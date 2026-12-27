// Creates the three demo accounts and the sample document. Safe to run again:
// existing accounts get their password reset to DEMO_PASSWORD, and the sample
// document and its shares are only created when missing.
//
//   npm run seed        (reads .env.local; needs SUPABASE_SECRET_KEY, local only)

const { SUPABASE_URL, SUPABASE_SECRET_KEY, DEMO_PASSWORD } = process.env;
for (const [name, value] of Object.entries({ SUPABASE_URL, SUPABASE_SECRET_KEY, DEMO_PASSWORD })) {
  if (!value) {
    console.error(`Missing ${name}. Copy .env.example to .env.local and fill it in.`);
    process.exit(1);
  }
}
if (DEMO_PASSWORD.length < 8) {
  console.error("DEMO_PASSWORD must be at least 8 characters.");
  process.exit(1);
}

// Keep in step with lib/demo.ts, which the sign-in page uses.
const DEMO_USERS = [
  { email: "maya@example.com", name: "Maya Chen" },
  { email: "leo@example.com", name: "Leo Martins" },
  { email: "priya@example.com", name: "Priya Nair" },
];

const SAMPLE_TITLE = "Team offsite plan";
const SAMPLE_CONTENT = [
  "<h1>Team offsite plan</h1>",
  "<p>Two days in <strong>Lisbon</strong>, 12 to 13 March. The goal is to <em>agree the roadmap for next quarter</em> and spend time together away from screens.</p>",
  "<h2>Agenda</h2>",
  "<ol><li><p><strong>Day 1:</strong> roadmap review and the three bets for next quarter</p></li><li><p><strong>Day 2:</strong> team retrospective, then a walking tour of Alfama</p></li></ol>",
  "<h2>Open questions</h2>",
  "<ul><li><p>Who books the venue? <u>Decide by Friday.</u></p></li><li><p>Do we invite the design contractors?</p></li></ul>",
  "<h3>Notes</h3>",
  "<p>Leo can edit this plan. Priya can read it but not change it. Maya owns it and decides who has access.</p>",
].join("");

const headers = {
  apikey: SUPABASE_SECRET_KEY,
  Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
  "Content-Type": "application/json",
};

async function call(path, init = {}) {
  const response = await fetch(`${SUPABASE_URL}${path}`, { ...init, headers: { ...headers, ...init.headers } });
  const text = await response.text();
  if (!response.ok) throw new Error(`${init.method ?? "GET"} ${path} failed (${response.status}): ${text}`);
  return text ? JSON.parse(text) : null;
}

async function findUserByEmail(email) {
  for (let page = 1; ; page++) {
    const { users } = await call(`/auth/v1/admin/users?page=${page}&per_page=200`);
    const match = users.find((user) => user.email?.toLowerCase() === email);
    if (match || users.length < 200) return match;
  }
}

async function ensureUser({ email, name }) {
  const existing = await findUserByEmail(email);
  const attributes = { password: DEMO_PASSWORD, email_confirm: true, user_metadata: { name } };
  if (existing) {
    await call(`/auth/v1/admin/users/${existing.id}`, { method: "PUT", body: JSON.stringify(attributes) });
    console.log(`  kept    ${email} (password reset)`);
    return existing.id;
  }
  const created = await call("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ email, ...attributes }) });
  console.log(`  created ${email}`);
  return created.id;
}

async function main() {
  console.log("Demo accounts:");
  const ids = [];
  for (const user of DEMO_USERS) ids.push(await ensureUser(user));
  const [maya, leo, priya] = ids;

  console.log("Sample document:");
  const title = encodeURIComponent(SAMPLE_TITLE);
  let [doc] = await call(`/rest/v1/documents?owner_id=eq.${maya}&title=eq.${title}&select=id&limit=1`);
  if (doc) {
    console.log(`  kept    "${SAMPLE_TITLE}"`);
  } else {
    [doc] = await call("/rest/v1/documents?select=id", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ owner_id: maya, updated_by: maya, title: SAMPLE_TITLE, content: SAMPLE_CONTENT }),
    });
    console.log(`  created "${SAMPLE_TITLE}"`);
  }

  // Only adds missing shares, so a role changed in the app is left alone.
  await call("/rest/v1/shares?on_conflict=document_id,user_id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates" },
    body: JSON.stringify([
      { document_id: doc.id, user_id: leo, role: "editor" },
      { document_id: doc.id, user_id: priya, role: "viewer" },
    ]),
  });
  console.log("  shared  with Leo (editor) and Priya (viewer)");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
