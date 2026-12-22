/** Where a plan's place opens: the phone's own map app, on the exact spot when the place was picked from the search. */
export function mapUrl(
  os: string,
  place: { label: string; latitude?: number | null | undefined; longitude?: number | null | undefined },
): string {
  const label = encodeURIComponent(place.label);
  const spot = typeof place.latitude === "number" && typeof place.longitude === "number" ? `${place.latitude},${place.longitude}` : null;
  if (os === "ios") return `https://maps.apple.com/?q=${label}${spot ? `&ll=${spot}` : ""}`;
  return `https://www.google.com/maps/search/?api=1&query=${spot ?? label}`;
}
