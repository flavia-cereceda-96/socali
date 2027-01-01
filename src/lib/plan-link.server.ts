import type { SupabaseClient } from "@supabase/supabase-js";

import { apiError } from "@/lib/api-route";
import {
  canManagePlan,
  linkSiteUrl,
  planLinkUrl,
} from "@/lib/api-schemas/plan-link";
import { PUBLIC_APP_ORIGIN } from "@/lib/appUrl";
import type { Database } from "@/integrations/supabase/types";

type Client = SupabaseClient<Database>;

/**
 * Stops anyone but the organiser or a co-organiser. A plan the caller can't see reads as not found, so nothing
 * about it leaks. Returns who organises it.
 */
export async function requirePlanManager(
  supabase: Client,
  planId: string,
  userId: string,
): Promise<{ createdBy: string }> {
  const [eventRead, partRead] = await Promise.all([
    supabase.from("events").select("created_by").eq("id", planId).maybeSingle(),
    supabase
      .from("event_participants")
      .select("role")
      .eq("event_id", planId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  if (eventRead.error) throw eventRead.error;
  if (partRead.error) throw partRead.error;
  if (!eventRead.data) throw apiError(404, "Plan not found");
  const createdBy = eventRead.data.created_by;
  if (!canManagePlan({ createdBy, myRole: partRead.data?.role }, userId)) {
    throw apiError(403, "Only the organisers can do this");
  }
  return { createdBy };
}

/** The plan's link as an address, or null when it has none. */
export async function readPlanLink(
  supabase: Client,
  planId: string,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("event_invite_links")
    .select("token")
    .eq("event_id", planId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  // Always the live website: a preview address would open a page other people can't see.
  return planLinkUrl(
    linkSiteUrl(process.env["LOVABLE_SITE_URL"], PUBLIC_APP_ORIGIN),
    data.token,
  );
}
