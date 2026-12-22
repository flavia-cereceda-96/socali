import { describe, expect, it } from "vitest";

import { toPlace, toPlaces } from "./place";

const paradiso = {
  properties: { name: "Paradiso", street: "Weteringschans", housenumber: "6", city: "Amsterdam", country: "Netherlands" },
  geometry: { coordinates: [4.8837824, 52.3621554] },
};

describe("places found while typing where a plan is", () => {
  it("a venue keeps its name, with its address beside it and its position", () => {
    expect(toPlace(paradiso)).toEqual({
      name: "Paradiso",
      detail: "Weteringschans 6, Amsterdam, Netherlands",
      latitude: 52.3621554,
      longitude: 4.8837824,
    });
  });
  it("an address without a venue is named by its street", () => {
    const place = toPlace({ properties: { street: "Main St", housenumber: "12", city: "Austin" }, geometry: { coordinates: [-97.7, 30.2] } });
    expect(place).toMatchObject({ name: "Main St 12", detail: "Austin" });
  });
  it("a result without a name or a position is left out, and repeats are shown once", () => {
    expect(toPlace({ properties: {}, geometry: { coordinates: [1, 2] } })).toBeNull();
    expect(toPlace({ properties: { name: "Nowhere" }, geometry: null })).toBeNull();
    expect(toPlaces([paradiso, paradiso, { properties: {} }], 5)).toHaveLength(1);
    expect(toPlaces("not a list", 5)).toEqual([]);
  });
});
