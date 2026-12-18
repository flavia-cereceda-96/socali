import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import { toPerson, type Person } from "@/lib/api-schemas/person";

type Client = SupabaseClient<Database>;
export type PersonOut = z.input<typeof Person>;

/** Stands in for a person the caller cannot see, such as someone they blocked. */
export function unknownPerson(userId: string): PersonOut {
  return { userId, name: "Someone", username: "", avatarUrl: null };
}

/** The people behind a set of user ids, as the phone shows them. Ids the caller cannot see are left out. */
export async function loadPeople(supabase: Client, ids: Iterable<string>): Promise<Map<string, PersonOut>> {
  const wanted = [...new Set(ids)];
  const people = new Map<string, PersonOut>();
  if (wanted.length === 0) return people;
  const { data, error } = await supabase
    .from("profiles")
    .select("user_id, username, display_name, avatar_url")
    .in("user_id", wanted);
  if (error) throw error;
  for (const row of data ?? []) people.set(row.user_id, toPerson(row));
  return people;
}

/** The ids of the caller's accepted friends. */
export async function friendIdsOf(supabase: Client, userId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("friends")
    .select("user_id, friend_id")
    .eq("status", "accepted")
    .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
  if (error) throw error;
  return new Set((data ?? []).map((f) => (f.user_id === userId ? f.friend_id : f.user_id)));
}

/** Decodes a base64 JPEG sent by the phone; anything else is refused. */
export function decodeJpeg(base64: string): Uint8Array {
  let binary: string;
  try {
    binary = atob(base64.replace(/^data:image\/[a-z]+;base64,/, ""));
  } catch {
    throw apiError(400, "The photo could not be read");
  }
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw apiError(400, "The photo must be a JPEG");
  return bytes;
}
