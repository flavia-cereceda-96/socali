import { expect, test } from "bun:test";

import { mapUrl } from "./maps";

test("on iPhone a place opens in Apple Maps, on its exact spot when it has one", () => {
  expect(mapUrl("ios", { label: "Paradiso, Amsterdam", latitude: 52.36, longitude: 4.88 })).toBe(
    "https://maps.apple.com/?q=Paradiso%2C%20Amsterdam&ll=52.36,4.88",
  );
  expect(mapUrl("ios", { label: "Mum's house" })).toBe("https://maps.apple.com/?q=Mum's%20house");
});

test("on Android a place opens in Google Maps", () => {
  expect(mapUrl("android", { label: "Paradiso", latitude: 52.36, longitude: 4.88 })).toBe(
    "https://www.google.com/maps/search/?api=1&query=52.36,4.88",
  );
  expect(mapUrl("android", { label: "Paradiso", latitude: null, longitude: null })).toBe(
    "https://www.google.com/maps/search/?api=1&query=Paradiso",
  );
});
