import { z } from "zod/v4";

/** A web address a plan can carry, such as where to buy tickets. Only http and https, so it always opens a page. */
export const LinkUrl = z
  .string()
  .trim()
  .max(500)
  .regex(/^https?:\/\/[^\s/]+\.[^\s]+$/i, "Enter a web address");

/** The words shown for a plan's link, chosen by whoever made the plan: "Buy tickets here". */
export const LinkLabel = z.string().trim().max(60);
