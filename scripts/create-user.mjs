// Provision a confirmed account while self-service sign-up is disabled.
// Usage: node scripts/create-user.mjs <email>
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
const email = process.argv[2]?.trim();

if (!supabaseUrl || !serviceRoleKey || !email) {
  throw new Error("Usage: node scripts/create-user.mjs <email> (requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).");
}

let password = process.env.NEW_USER_PASSWORD;
if (!password) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  password = (await prompt.question(`Password for ${email}: `)).trim();
  prompt.close();
}
if (!password) throw new Error("A password is required.");

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (error) throw error;

console.log(`Created confirmed account ${data.user.email} (${data.user.id}) on ${new URL(supabaseUrl).host}.`);
