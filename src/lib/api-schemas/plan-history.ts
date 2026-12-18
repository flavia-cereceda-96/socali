// Which of a person's plans count as coming up and which as past. Days are local calendar days (YYYY-MM-DD).
export type PlanDayRow = {
  id: string;
  date: string | null;
  end_date: string | null;
  created_by: string;
  creator_rsvp: string | null;
};

/**
 * Coming up: dated plans that have not ended, which the person made or was invited to and has not declined.
 * Past: plans that ended before today and that the person went to. Both come back soonest-to-today first:
 * coming up from the nearest day forward, past from the most recent day backward.
 */
export function splitPlanHistory(
  rows: PlanDayRow[],
  myStatusByPlan: Map<string, string>,
  userId: string,
  today: string,
): { upcoming: PlanDayRow[]; past: PlanDayRow[] } {
  const upcoming: PlanDayRow[] = [];
  const past: PlanDayRow[] = [];
  for (const row of rows) {
    if (!row.date) continue;
    const mine = row.created_by === userId;
    const status = mine ? (row.creator_rsvp ?? "confirmed") : myStatusByPlan.get(row.id);
    if (status === undefined) continue;
    const lastDay = row.end_date && row.end_date > row.date ? row.end_date : row.date;
    if (lastDay >= today) {
      if (status !== "declined") upcoming.push(row);
    } else if (status === "confirmed") past.push(row);
  }
  const byDay = (a: PlanDayRow, b: PlanDayRow) => (a.date ?? "").localeCompare(b.date ?? "") || a.id.localeCompare(b.id);
  upcoming.sort(byDay);
  past.sort((a, b) => byDay(b, a));
  return { upcoming, past };
}
