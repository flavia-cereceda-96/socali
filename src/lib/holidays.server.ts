import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";
import { nationalHolidays, type Holiday } from "@/lib/api-schemas/holidays";

/**
 * A country's public holidays for one year. They are looked up once at the holiday source and kept in the
 * database, so the calendar does not depend on that source every time it opens.
 */
export async function holidaysFor(supabase: SupabaseClient<Database>, country: string, year: number): Promise<Holiday[]> {
  const [loaded, saved] = await Promise.all([
    supabase.from("public_holiday_years").select("year").eq("country_code", country).eq("year", year).maybeSingle(),
    supabase
      .from("public_holidays")
      .select("day, name, local_name")
      .eq("country_code", country)
      .gte("day", `${year}-01-01`)
      .lte("day", `${year}-12-31`)
      .order("day")
      .order("name"),
  ]);
  if (loaded.error) throw loaded.error;
  if (saved.error) throw saved.error;
  if (loaded.data) return saved.data.map((row) => ({ date: row.day, name: row.name, localName: row.local_name }));

  let holidays: Holiday[];
  try {
    const answer = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`, {
      signal: AbortSignal.timeout(8000),
    });
    // A country the source does not know has no holidays to show; that is remembered too.
    if (answer.status === 404 || answer.status === 400) holidays = [];
    else if (!answer.ok) throw new Error(`holiday source answered ${answer.status}`);
    else holidays = nationalHolidays(await answer.json());
  } catch (cause) {
    console.error("holiday lookup failed", country, year, cause instanceof Error ? cause.message : cause);
    throw apiError(503, "Public holidays could not be loaded");
  }

  // Shared reference data nobody may write from the app: the server saves it once for everyone.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (holidays.length > 0) {
    const { error } = await supabaseAdmin
      .from("public_holidays")
      .upsert(
        holidays.map((holiday) => ({ country_code: country, day: holiday.date, name: holiday.name, local_name: holiday.localName })),
        { onConflict: "country_code,day,name", ignoreDuplicates: true },
      );
    if (error) throw error;
  }
  const { error } = await supabaseAdmin
    .from("public_holiday_years")
    .upsert({ country_code: country, year }, { onConflict: "country_code,year", ignoreDuplicates: true });
  if (error) throw error;
  return holidays;
}
