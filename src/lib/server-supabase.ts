import { createClient, type User } from "@supabase/supabase-js";
import { getRequestHeader } from "@tanstack/react-start/server";

/** Server-function helpers. Only call these inside a createServerFn handler. */

function publicConfig() {
  const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"];
  const anon =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    process.env["SUPABASE_ANON_KEY"] ??
    process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
  return { url, anon };
}

/** The signed-in caller, verified from the request's bearer token; null when not signed in. */
export async function getRequestUser(): Promise<User | null> {
  const { url, anon } = publicConfig();
  const authorization = getRequestHeader("Authorization");
  if (!url || !anon || !authorization?.startsWith("Bearer ")) return null;
  const client = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
}

/** Privileged client that bypasses row-level security. Use only after verifying the caller. */
export function createAdminClient() {
  const { url } = publicConfig();
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
