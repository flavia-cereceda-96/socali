import { createServerFn } from "@tanstack/react-start";
import { PaymentRequiredError, RateLimitError, streamChatCompletion } from "@lovable.dev/ai-gateway";
import { z } from "zod";

const inputSchema = z.object({ usage: z.string().max(200).default("") });

/** AI-powered vibe suggestion for the onboarding bio. */
export const suggestVibe = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<{ suggestion?: string; error?: string }> => {
    const { usage } = data;
    const context =
      usage === "spouse"
        ? "coordinating plans with their partner"
        : usage === "friends"
          ? "organising group hangs with friends"
          : usage === "own"
            ? "managing their own personal schedule"
            : "general life planning";

    const systemPrompt = `You write short, fun, personal "vibe" bios for a social planning app called Cali. Each bio is one or two sentences max (under 150 characters), uses 1-2 emojis naturally, and follows this pattern: mention something the user is "always down for" and something they'd "skip" or "hard pass" on. Be playful and modern. Return ONLY the bio text, no quotes, no preamble.`;
    const userPrompt = `Generate a vibe bio for someone who is mainly using this app for ${context}.`;

    try {
      const stream = await streamChatCompletion({
        model: "google/gemini-3.8-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      });
      let suggestion = "";
      for await (const chunk of stream) {
        suggestion += chunk.choices?.[0]?.delta?.content ?? "";
      }
      return { suggestion: suggestion.trim() };
    } catch (error) {
      if (error instanceof RateLimitError) return { error: "Rate limited, try again in a moment" };
      if (error instanceof PaymentRequiredError) return { error: "AI credits exhausted" };
      console.error(error);
      return { error: "AI gateway error" };
    }
  });
