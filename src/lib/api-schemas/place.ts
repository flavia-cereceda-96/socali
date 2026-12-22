import { z } from "zod/v4";

/** A place found while typing where a plan is. */
export const Place = z.object({
  name: z.string(),
  // The rest of the address, such as "Weteringschans 6, Amsterdam, Netherlands"; empty when nothing more is known.
  detail: z.string(),
  latitude: z.number(),
  longitude: z.number(),
});

type Feature = {
  properties?: Record<string, unknown> | null;
  geometry?: { coordinates?: unknown } | null;
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** A place from one search result of the map service; null when it has no name, street or position. */
export function toPlace(feature: Feature): z.infer<typeof Place> | null {
  const props = feature.properties ?? {};
  const coordinates = feature.geometry?.coordinates;
  if (!Array.isArray(coordinates)) return null;
  const [longitude, latitude] = coordinates as unknown[];
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  const street = [text(props["street"]), text(props["housenumber"])].filter(Boolean).join(" ");
  const name = text(props["name"]) || street;
  if (!name) return null;
  const parts = [street, text(props["city"]) || text(props["county"]) || text(props["state"]), text(props["country"])];
  const detail = [...new Set(parts.filter((part) => part && part !== name))].join(", ");
  return { name, detail, latitude, longitude };
}

/** Search results as places, without the ones that read the same. */
export function toPlaces(features: unknown, limit: number): z.infer<typeof Place>[] {
  if (!Array.isArray(features)) return [];
  const seen = new Set<string>();
  const places: z.infer<typeof Place>[] = [];
  for (const feature of features as Feature[]) {
    const place = feature && typeof feature === "object" ? toPlace(feature) : null;
    if (!place) continue;
    const key = `${place.name}|${place.detail}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    places.push(place);
    if (places.length >= limit) break;
  }
  return places;
}
