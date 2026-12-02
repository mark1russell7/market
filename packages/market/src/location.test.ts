import { parseOpeningHours } from "@mark1russell7/algebra/opening-hours";
import { describe, expect, it } from "vitest";
import { OSM_SOURCE, locationFromOsm, locationOpenAt, parseOsmRef, sellerLocationSchema, type OsmElement, type SellerLocation } from "./location.ts";
import { offerSchema } from "./records.ts";

const at = "2026-12-01T12:00:00Z";
const hours = parseOpeningHours("Mo-Sa 10:00-20:00; PH off", "Europe/Berlin");

/** A store in Berlin, with each optional fact. */
const store: SellerLocation = {
  id: "example-shop:berlin-mitte",
  seller: { id: "example-shop", name: "Example Shop" },
  name: "Example Shop Mitte",
  place: { value: { point: { lat: 52.5219, lon: 13.4132 }, osm: { type: "node", id: 123 }, address: "Alexanderplatz 1, Berlin" }, source: "openstreetmap", at },
  brands: { value: ["Brand A", "Brand B"], source: "https://shop.example.org/stores/mitte", at },
  kinds: { value: ["jewelry"], source: "https://shop.example.org/stores/mitte", at },
  hours: { value: { schedule: hours.schedule, text: "Mo-Sa 10:00-20:00; PH off" }, source: "openstreetmap", at },
};

describe("sellerLocationSchema", () => {
  it("accepts a store with each fact, and a store with only its place", () => {
    expect(hours.problems).toEqual([]);
    expect(sellerLocationSchema.parse(store)).toEqual(store);
    const bare: SellerLocation = { id: "s", seller: {}, name: "S", place: { value: { point: { lat: 52.5, lon: 13.4 } }, source: "https://example.org", at } };
    expect(sellerLocationSchema.parse(bare)).toEqual(bare);
  });

  it("refuses a bad point, a bad source, a bad instant, a bad schedule and a field it does not know", () => {
    const refuse = (change: (copy: Record<string, unknown>) => unknown): void => {
      const copy = structuredClone(store) as unknown as Record<string, unknown>;
      change(copy);
      expect(sellerLocationSchema.safeParse(copy).success).toBe(false);
    };
    const place = (copy: Record<string, unknown>) => (copy["place"] as { value: { point: { lat: number; lon: number }; osm?: { id: number } } }).value;
    refuse((copy) => (place(copy).point.lat = 91));
    refuse((copy) => (place(copy).point.lon = 180));
    refuse((copy) => (place(copy).point.lon = Number.NaN));
    refuse((copy) => (place(copy).osm = { id: 0 }));
    refuse((copy) => ((copy["brands"] as { source: string }).source = "http://shop.example.org"));
    refuse((copy) => ((copy["brands"] as { source: string }).source = "Open Street Map"));
    refuse((copy) => ((copy["kinds"] as { at: string }).at = "yesterday"));
    refuse((copy) => ((copy["hours"] as { value: { schedule: { zone: string } } }).value.schedule.zone = "Not/AZone"));
    refuse((copy) => ((copy["hours"] as { value: { schedule: unknown } }).value.schedule = { zone: "Europe/Berlin", rules: [1] }));
    refuse((copy) => (copy["phone"] = "123"));
  });
});

describe("locationOpenAt", () => {
  it("tells if the store is open at an instant, with the dates of public holidays as input", () => {
    // Monday 7 December 2026, 12:00 in Berlin (UTC+1), and Sunday 6 December
    expect(locationOpenAt(store, Date.parse("2026-12-07T11:00:00Z"))).toBe(true);
    expect(locationOpenAt(store, Date.parse("2026-12-07T19:30:00Z"))).toBe(false);
    expect(locationOpenAt(store, Date.parse("2026-12-06T11:00:00Z"))).toBe(false);
    expect(locationOpenAt(store, Date.parse("2026-12-07T11:00:00Z"), { PH: ["2026-12-07"] })).toBe(false);
  });

  it("gives undefined for a store with no hours, and for a bad instant", () => {
    const { hours: _, ...noHours } = store;
    expect(locationOpenAt(noHours, Date.parse("2026-12-07T11:00:00Z"))).toBeUndefined();
    expect(locationOpenAt(store, Number.NaN)).toBeUndefined();
  });
});

describe("parseOsmRef", () => {
  it("reads an element of each type, and refuses a different text", () => {
    expect(parseOsmRef("node/123")).toEqual({ type: "node", id: 123 });
    expect(parseOsmRef("way/45")).toEqual({ type: "way", id: 45 });
    expect(parseOsmRef("relation/6")).toEqual({ type: "relation", id: 6 });
    for (const text of ["node/0", "node/-1", "area/3", "node/12x", "node/", " node/1", "node/99999999999999999999"]) {
      expect(parseOsmRef(text)).toBeUndefined();
    }
  });
});

describe("locationFromOsm", () => {
  /** An invented jewelry store in Berlin, with each tag that the function reads. */
  const element: OsmElement = {
    id: "node/123",
    point: { lat: 52.5219, lon: 13.4132 },
    tags: {
      name: "Example Jewels Mitte",
      brand: "Example Jewels",
      "brand:wikidata": "Q1",
      shop: "jewelry;watches",
      opening_hours: "Mo-Sa 10:00-20:00; PH off",
      "addr:housenumber": "1",
      "addr:street": "Alexanderplatz",
      "addr:city": "Berlin",
      "addr:postcode": "10178",
    },
  };

  it("gives a store record with each fact, cited to OpenStreetMap", () => {
    const location = locationFromOsm(element, { at, zone: "Europe/Berlin" });
    expect(sellerLocationSchema.parse(location)).toEqual(location);
    expect(location.id).toBe("osm:node/123");
    expect(location.seller).toEqual({ id: "Q1", name: "Example Jewels" });
    expect(location.name).toBe("Example Jewels Mitte");
    expect(location.place).toEqual({ value: { point: element.point, osm: { type: "node", id: 123 }, address: "1 Alexanderplatz, Berlin, 10178" }, source: OSM_SOURCE, at });
    expect(location.brands?.value).toEqual(["Example Jewels"]);
    expect(location.kinds?.value).toEqual(["jewelry", "watches"]);
    expect(location.hours?.value.text).toBe("Mo-Sa 10:00-20:00; PH off");
    expect(location.hours?.value.problems).toBeUndefined();
    // Monday 7 December 2026, 12:00 in Berlin
    expect(locationOpenAt(location, Date.parse("2026-12-07T11:00:00Z"))).toBe(true);
    expect(locationOpenAt(location, Date.parse("2026-12-06T11:00:00Z"))).toBe(false);
  });

  it("gives only the place for an element with no tags, and names it by the element", () => {
    const location = locationFromOsm({ id: "way/45", point: { lat: 52.5, lon: 13.4 }, tags: {} }, { at, zone: "Europe/Berlin" });
    expect(sellerLocationSchema.parse(location)).toEqual(location);
    expect(location).toEqual({ id: "osm:way/45", seller: {}, name: "way/45", place: { value: { point: { lat: 52.5, lon: 13.4 }, osm: { type: "way", id: 45 } }, source: OSM_SOURCE, at } });
  });

  it("names a store by its brand, takes the operator as the seller, and skips blank tags", () => {
    const location = locationFromOsm({ id: "node/7", point: { lat: 52.5, lon: 13.4 }, tags: { brand: " Example Toys ", name: " ", shop: "toys; ;toys" } }, { at, zone: "Europe/Berlin" });
    expect(location.name).toBe("Example Toys");
    expect(location.kinds?.value).toEqual(["toys"]);
    const operated = locationFromOsm({ id: "node/8", point: { lat: 52.5, lon: 13.4 }, tags: { name: "Kiosk", operator: "Example Kiosks" } }, { at, zone: "Europe/Berlin" });
    expect(operated.seller).toEqual({ name: "Example Kiosks" });
    expect(sellerLocationSchema.parse(operated)).toEqual(operated);
  });

  it("keeps the hours text and its problems when the parser skips a part", () => {
    const location = locationFromOsm({ id: "node/9", point: { lat: 52.5, lon: 13.4 }, tags: { name: "S", opening_hours: "Mo-Fr 09:00-18:00; by appointment" } }, { at, zone: "Europe/Berlin" });
    expect(location.hours?.value.text).toBe("Mo-Fr 09:00-18:00; by appointment");
    expect(location.hours?.value.problems?.length).toBeGreaterThan(0);
    expect(sellerLocationSchema.parse(location)).toEqual(location);
  });
});

describe("the locationId of an offer", () => {
  it("names the store of an offer", () => {
    const offer = {
      id: "example-shop:1",
      source: "example-shop",
      sourceId: "1",
      title: "A ring",
      seller: { id: "example-shop" },
      locationId: store.id,
      condition: "new",
      format: "fixed-price",
      gtins: [],
      partNumbers: [],
      specs: [],
    };
    expect(offerSchema.parse(offer).locationId).toBe(store.id);
    expect(offerSchema.safeParse({ ...offer, locationId: " " }).success).toBe(false);
  });
});
