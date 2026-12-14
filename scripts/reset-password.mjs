// Set a new password for an existing account (the app has no self-service password reset).
// Usage: node scripts/reset-password.mjs <email>
// Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the environment, .env, or .dev.vars,
// and the password from NEW_USER_PASSWORD (or an interactive prompt) so it stays out of shell history.
import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { URL } from "node:url";
import { createClient } from "@supabase/supabase-js";

for (const fileName of [".env", ".dev.vars"]) {
  if (existsSync(fileName)) process.loadEnvFile(fileName);
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.argv[2]?.trim().toLowerCase();

if (!supabaseUrl || !serviceRoleKey || !email) {
  throw new Error(
    "Usage: node scripts/reset-password.mjs <email> (requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).",
  );
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let user;
for (let page = 1; !user; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  user = data.users.find((candidate) => candidate.email?.toLowerCase() === email);
  if (data.users.length < 1000) break;
}
if (!user) {
  throw new Error(
    `No account for ${email} on ${new URL(supabaseUrl).host}. Create it with: node scripts/create-user.mjs ${email}`,
  );
}

let password = process.env.NEW_USER_PASSWORD;
if (!password) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  password = (await prompt.question(`New password for ${email}: `)).trim();
  prompt.close();
}
if (!password) throw new Error("A password is required.");

const { error } = await admin.auth.admin.updateUserById(user.id, { password, email_confirm: true });
if (error) throw error;

console.log(`Updated password for ${user.email} (${user.id}) on ${new URL(supabaseUrl).host}.`);
