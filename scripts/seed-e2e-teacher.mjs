import { existsSync } from "node:fs";
import { URL } from "node:url";
import { createClient } from "@supabase/supabase-js";

for (const fileName of [".env", ".dev.vars"]) {
  if (existsSync(fileName)) process.loadEnvFile(fileName);
}

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.E2E_USERNAME;
const password = process.env.E2E_PASSWORD;

if (!supabaseUrl || !serviceRoleKey || !email || !password) {
  throw new Error(
    "Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, E2E_USERNAME, and E2E_PASSWORD to provision the local E2E teacher.",
  );
}

const url = new URL(supabaseUrl);
if (url.protocol !== "http:" || !["localhost", "127.0.0.1", "::1"].includes(url.hostname) || url.port !== "54321") {
  throw new Error("E2E teacher provisioning is restricted to local Supabase at port 54321.");
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const { data, error } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
});
if (error) throw error;

const userId = data.user?.id;
if (!userId) throw new Error("Supabase did not return the new E2E teacher account.");

const { data: roles, error: roleError } = await admin.from("profile_roles").select("role").eq("user_id", userId);

if (roleError || !roles?.some(({ role }) => role === "teacher")) {
  const { error: cleanupError } = await admin.auth.admin.deleteUser(userId);
  if (roleError && cleanupError) {
    throw new AggregateError([roleError, cleanupError], "E2E teacher role check and cleanup both failed.");
  }
  if (roleError) throw roleError;
  if (cleanupError) throw cleanupError;
  throw new Error("The new E2E account does not have the teacher role.");
}

console.log("Provisioned the local E2E teacher account.");
