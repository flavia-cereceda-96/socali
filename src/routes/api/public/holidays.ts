import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { CountryCode, Holiday } from "@/lib/api-schemas/holidays";

export const Route = createFileRoute("/api/public/holidays")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listHolidays",
        summary: "The country-wide public holidays of one country in one year, in date order.",
        input: z.object({ country: CountryCode, year: z.number().int() }),
        output: z.object({ holidays: z.array(Holiday) }),
        handler: async ({ input, supabase }) => {
          const thisYear = new Date().getUTCFullYear();
          if (input.year < thisYear - 1 || input.year > thisYear + 5) return { holidays: [] };
          const { holidaysFor } = await import("@/lib/holidays.server");
          return { holidays: await holidaysFor(supabase, input.country, input.year) };
        },
      }),
    ),
  },
});
