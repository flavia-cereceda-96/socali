import { createServerFn } from "@tanstack/react-start";
import { PaymentRequiredError, RateLimitError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { getRequestUser } from "@/lib/server-supabase";

const inputSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  today: z.string().max(40),
  weekday: z.string().max(40),
  friends: z.array(z.object({ id: z.string(), username: z.string() })).default([]),
  current: z.record(z.unknown()).default({}),
});

export interface ParsedEvent {
  error?: string;
  title?: string | null;
  emoji?: string | null;
  date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  no_time?: boolean;
  friend_ids?: string[];
  unmatched_names?: string[];
  location?: string | null;
}

const schema = {
  type: "object",
  properties: {
    title: { type: ["string", "null"] },
    emoji: { type: ["string", "null"] },
    date: { type: ["string", "null"], description: "YYYY-MM-DD" },
    start_time: { type: ["string", "null"], description: "HH:MM" },
    end_time: { type: ["string", "null"], description: "HH:MM" },
    no_time: { type: "boolean" },
    friend_ids: { type: "array", items: { type: "string" } },
    unmatched_names: { type: "array", items: { type: "string" } },
    location: { type: ["string", "null"] },
  },
  required: ["title", "emoji", "date", "start_time", "end_time", "no_time", "friend_ids", "unmatched_names", "location"],
  additionalProperties: false,
};

/** Parses a natural-language plan description into structured event fields. */
export const parseEvent = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<ParsedEvent> => {
    const user = await getRequestUser();
    if (!user) return { error: "Sign in required" };
    const { text, today, weekday, friends, current } = data;

    const friendList = friends
      .slice(0, 300)
      .map((f) => `${f.id}: ${f.username}`)
      .join("\n");

    const system = `You extract event details for a social planning app. Today is ${today} (${weekday}).
Resolve relative dates ("tomorrow", "next Friday", "this weekend" = upcoming Saturday) to YYYY-MM-DD. Times as 24h HH:MM.
Only set fields the user actually stated or clearly implied; leave others null. Merge with already-known fields: ${JSON.stringify(current)}.
If the user says no time / all day / whenever, set no_time true.
Title: short, catchy event name deduced from context (e.g. "Dinner with Maya" -> "Dinner"). Pick one fitting emoji.
Match mentioned people ONLY against this friends list (id: username), fuzzy on names/nicknames:
${friendList || "(no friends)"}
Put names you couldn't match in unmatched_names.`;

    try {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        reasoning: { effort: "low" },
        instructions: system,
        input: [{ role: "user", content: text }],
        text: { format: { type: "json_schema", name: "event", strict: true, schema } },
      });
      let out = "";
      for await (const event of stream) {
        if (event.type === "response.output_text.delta") out += event.delta ?? "";
      }
      const parsed = JSON.parse(out || "{}") as ParsedEvent;
      const validIds = new Set(friends.map((f) => f.id));
      parsed.friend_ids = (parsed.friend_ids || []).filter((id) => validIds.has(id));
      return parsed;
    } catch (error) {
      if (error instanceof RateLimitError) return { error: "Too many requests, try again in a moment" };
      if (error instanceof PaymentRequiredError) return { error: "AI credits exhausted" };
      console.error(error);
      return { error: "AI error" };
    }
  });
