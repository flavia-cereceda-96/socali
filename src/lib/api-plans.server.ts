import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { toPerson, type PersonRow } from "@/lib/api-schemas/person";
import { pollQuestions, toPlan, type EventRow, type Plan } from "@/lib/api-schemas/plan";
import { splitPlanHistory, type PlanDayRow } from "@/lib/api-schemas/plan-history";

type Client = SupabaseClient<Database>;
const PAGE = 1000;
const MAX_PAGES = 10;

/** Turns event rows into the phone's plans, with who is going. Invitations the caller declined are left out. */
export async function buildPlans(supabase: Client, userId: string, rows: EventRow[]): Promise<z.input<typeof Plan>[]> {
  if (rows.length === 0) return [];
  const { data: participants, error: partError } = await supabase
    .from("event_participants")
    .select("event_id, user_id, status")
    .in(
      "event_id",
      rows.map((e) => e.id),
    );
  if (partError) throw partError;

  const personIds = new Set<string>();
  // Organisers are named on Home ("Maya wants your vote"), going or not.
  for (const e of rows) personIds.add(e.created_by);
  for (const p of participants ?? []) if (p.status === "confirmed") personIds.add(p.user_id);
  const people = new Map<string, PersonRow>();
  if (personIds.size > 0) {
    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("user_id, username, display_name, avatar_url")
      .in("user_id", [...personIds]);
    if (profileError) throw profileError;
    for (const p of profiles ?? []) people.set(p.user_id, p);
  }

  // On an open poll the lists show "Vote" until the caller has voted.
  const openIds = rows.filter((e) => e.poll_status === "open").map((e) => e.id);
  const voted = new Set<string>();
  if (openIds.length > 0) {
    const { data: voters, error: voterError } = await supabase
      .from("event_poll_voters")
      .select("event_id")
      .eq("user_id", userId)
      .in("event_id", openIds);
    if (voterError) throw voterError;
    for (const v of voters ?? []) voted.add(v.event_id);
  }
  // Someone who voted on some questions only still has the others waiting. Not knowing never hides the plans.
  const missing = new Map<string, ("day" | "time" | "idea")[]>();
  if (voted.size > 0) {
    const { data: open, error: openError } = await supabase.rpc("my_poll_missing", { _event_ids: [...voted] });
    if (openError) console.error("listPlans: open questions not read", openError.message);
    for (const row of open ?? []) missing.set(row.event_id, pollQuestions(row.missing));
  }

  // The organiser's own open polls carry how far the vote is, so Home can say when it is time to pick the winners.
  const progress = new Map<string, { voted: number; people: number; everyone: boolean }>();
  await Promise.all(
    rows
      .filter((e) => e.poll_status === "open" && e.created_by === userId)
      .map(async (e) => {
        const { data, error } = await supabase.rpc("plan_poll_progress", { _event_id: e.id });
        if (error) throw error;
        progress.set(e.id, pollProgress(data, (participants ?? []).filter((p) => p.event_id === e.id && p.user_id !== userId && p.status !== "declined").length));
      }),
  );

  return rows.flatMap((e) => {
    const mine = (participants ?? []).filter((p) => p.event_id === e.id);
    const myStatus = mine.find((p) => p.user_id === userId)?.status;
    // A declined invitation stays out of the caller's lists.
    if (e.created_by !== userId && myStatus === "declined") return [];
    const goingIds = [
      ...(e.creator_rsvp === "confirmed" ? [e.created_by] : []),
      ...mine.filter((p) => p.status === "confirmed").map((p) => p.user_id),
    ];
    const going = [...new Set(goingIds)].flatMap((id) => {
      const person = people.get(id);
      return person ? [toPerson(person)] : [];
    });
    const organiser = people.get(e.created_by);
    return [
      toPlan(e, userId, myStatus, going, voted.has(e.id), {
        organizerName: organiser ? toPerson(organiser).name : undefined,
        progress: progress.get(e.id),
        missing: missing.get(e.id),
      }),
    ];
  });
}

/**
 * Reads the vote's progress as the database reports it. `invited` is the number of people with an account on the
 * plan who haven't declined. Everyone has voted when nobody invited is missing, nobody who voted still has a
 * question open, and at least one friend is in.
 */
export function pollProgress(raw: unknown, invited: number): { voted: number; people: number; everyone: boolean } {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  const missing = Array.isArray(data["missingIds"]) ? data["missingIds"].length : 0;
  const friends = invited + count(data["linkVoters"]);
  return { voted: count(data["voted"]), people: count(data["people"]), everyone: friends > 0 && missing === 0 && count(data["partial"]) === 0 };
}

/** Every dated plan the caller made or answered, split into coming up and past as of `today`. */
export async function planHistory(supabase: Client, userId: string, today: string) {
  // The two lists do not depend on each other, so they are read side by side.
  const readDays = async () => {
    const rows: PlanDayRow[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const { data, error } = await supabase
        .from("events")
        .select("id, date, end_date, created_by, creator_rsvp")
        .not("date", "is", null)
        .order("id", { ascending: true })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw error;
      rows.push(...(data ?? []));
      if ((data ?? []).length < PAGE) break;
    }
    return rows;
  };
  const readAnswers = async () => {
    const answers = new Map<string, string>();
    for (let page = 0; page < MAX_PAGES; page++) {
      const { data, error } = await supabase
        .from("event_participants")
        .select("event_id, status")
        .eq("user_id", userId)
        .order("event_id", { ascending: true })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw error;
      for (const p of data ?? []) answers.set(p.event_id, p.status);
      if ((data ?? []).length < PAGE) break;
    }
    return answers;
  };
  const [rows, answers] = await Promise.all([readDays(), readAnswers()]);
  return splitPlanHistory(rows, answers, userId, today);
}
