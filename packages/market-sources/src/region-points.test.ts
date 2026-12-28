import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  divisionsOf,
  linodePlace,
  parseGeoNamesCities,
  placeKey,
  placeRegions,
  REGION_POINT_TABLE,
  REGION_POINTS_SOURCES,
  regionPoint,
  regionPointsDataText,
  type PlacedRegion,
} from "./region-points.ts";

// Made-up rows in the 19 columns of the cities table of GeoNames. The names, the points and the counts are not real.
const row = (id: string, name: string, alternates: string, lat: number, lon: number, cls: string, country: string, admin1: string, population: number): string =>
  [id, name, name, alternates, String(lat), String(lon), cls, "PPL", country, "", admin1, "", "", "", String(population), "", "10", "Etc/UTC", "2026-01-01"].join("\t");

const TABLE = [
  row("1", "Alpha", "Alfa,Älpha Town", 10, 20, "P", "XA", "01", 50000),
  row("2", "Alpha", "", 11, 21, "P", "XA", "02", 20000),
  row("3", "Beta", "", 12, 22, "P", "XA", "03", 30000),
  row("4", "Gamma", "", 13, 23, "P", "XB", "09", 40000),
  row("5", "Alpha Lake", "", 14, 24, "H", "XA", "01", 0),
  "6\tBroken\tBroken\t\tnot-a-number\t1\tP\tPPL\tXA\t\t01\t\t\t\t100",
].join("\n");


describe("parseGeoNamesCities", () => {
  it("keeps the populated places with a point, and the keys of each name", () => {
    const cities = parseGeoNamesCities(TABLE);
    expect(cities.map((item) => item.geonameId)).toEqual(["1", "2", "3", "4"]);
    expect(cities[0]).toEqual({ geonameId: "1", name: "Alpha", keys: ["alpha", "alfa", "alpha town"], country: "XA", admin1: "01", lat: 10, lon: 20, population: 50000 });
  });

  it("reads rows that end with a carriage return", () => {
    expect(parseGeoNamesCities(TABLE.replaceAll("\n", "\r\n"))).toHaveLength(4);
  });
});

describe("placeKey", () => {
  it("removes the accents and the case, and keeps one space between the words", () => {
    expect(placeKey("  São   Paulo ")).toBe("sao paulo");
    expect(placeKey("Zürich")).toBe("zurich");
  });
});

describe("linodePlace", () => {
  it("gives the city of a label, with the state in the United States", () => {
    expect(linodePlace("x-one", "Alpha, XA", "xa")).toEqual({ key: "linode/x-one", country: "XA", name: "Alpha" });
    expect(linodePlace("x-two", "Alpha 2, XA", "xa")).toEqual({ key: "linode/x-two", country: "XA", name: "Alpha" });
    expect(linodePlace("us-x", "Newtown, NJ", "us")).toEqual({ key: "linode/us-x", country: "US", name: "Newtown", admin1: "NJ" });
  });

  it("keeps a city name that ends with digits but no space, and a label with no code", () => {
    expect(linodePlace("x", "Area51, XA", "xa").name).toBe("Area51");
    expect(linodePlace("y", "Alpha 3", "xa")).toEqual({ key: "linode/y", country: "XA", name: "Alpha" });
    expect(linodePlace("z", "Alpha, Somewhere", "us")).toEqual({ key: "linode/z", country: "US", name: "Alpha, Somewhere" });
  });

  // The probe of the class of slow regular expressions (CodeQL js/polynomial-redos): a long run of spaces must read in linear time.
  it("reads a label of many spaces in linear time", () => {
    const spaces = " ".repeat(200_000);
    expect(linodePlace("x", `a${spaces}b${spaces}1${spaces}x, XA`, "xa").name).toBe(`a${spaces}b${spaces}1${spaces}x`);
    expect(linodePlace("x", `a${spaces}${spaces}`, "xa").name).toBe("a");
    expect(placeKey(`a${spaces}b`)).toBe("a b");
  }, 2000);
});

describe("placeRegions (AL-201)", () => {
  const cities = parseGeoNamesCities(TABLE);
  const none = new Map<string, Set<string>>();

  it("gives the city of the name with the most people, by any of its names", () => {
    const result = placeRegions([{ key: "p/a", country: "XA", name: "ALFA" }, { key: "p/b", country: "XA", name: "Beta" }], cities, none, {});
    expect(result.placed).toEqual([
      { key: "p/a", lat: 10, lon: 20, geonameId: "1", city: "Alpha" },
      { key: "p/b", lat: 12, lon: 22, geonameId: "3", city: "Beta" },
    ]);
    expect(result.unplaced).toEqual([]);
  });

  it("takes the city in the state that the provider gives", () => {
    expect(placeRegions([{ key: "p/a", country: "XA", name: "Alpha", admin1: "02" }], cities, none, {}).placed[0]?.geonameId).toBe("2");
  });

  it("gives no point to a name of a division whose city is in another division", () => {
    const divisions = divisionsOf([{ country: "XA", code: "03", name: "Alpha" }, { country: "XB", code: "09", name: "Gamma" }]);
    const result = placeRegions([{ key: "p/a", country: "XA", name: "Alpha" }, { key: "p/g", country: "XB", name: "Gamma" }], cities, divisions, {});
    expect(result.unplaced).toEqual([{ key: "p/a", reason: '"Alpha" names a division of XA, and the city Alpha is not in it.' }]);
    expect(result.placed.map((item) => item.key)).toEqual(["p/g"]);
  });

  it("gives no point to a name with no city in the country", () => {
    const result = placeRegions([{ key: "p/z", country: "XB", name: "Alpha" }], cities, none, {});
    expect(result.unplaced).toEqual([{ key: "p/z", reason: 'No city of GeoNames has the name "Alpha" in XB.' }]);
  });

  it("takes the city of an alias, and its state skips the rule of the divisions", () => {
    const divisions = divisionsOf([{ country: "XA", code: "03", name: "Alpha" }]);
    const result = placeRegions([{ key: "p/area", country: "XA", name: "Some Area" }], cities, divisions, { "p/area": { name: "Alpha", admin1: "02", reason: "made up" } });
    expect(result.placed).toEqual([{ key: "p/area", lat: 11, lon: 21, geonameId: "2", city: "Alpha" }]);
  });

  it("gives each region one result, and each point is the point of a city of the country of the region", async () => {
    const arbitrary = fc.array(
      fc.record({ country: fc.constantFrom("XA", "XB"), name: fc.constantFrom("Alpha", "Beta", "Gamma", "Delta"), admin1: fc.option(fc.constantFrom("01", "02", "09"), { nil: undefined }) }),
      { maxLength: 12 },
    );
    await fc.assert(
      fc.property(arbitrary, (list) => {
        const places = list.map((item, index) => ({ key: `p/${String(index)}`, ...item }));
        const result = placeRegions(places, cities, divisionsOf([{ country: "XA", code: "09", name: "Beta" }]), {});
        expect(result.placed.length + result.unplaced.length).toBe(places.length);
        for (const placed of result.placed) {
          const place = places.find((item) => item.key === placed.key);
          const match = cities.find((item) => item.geonameId === placed.geonameId);
          expect(match?.country).toBe(place?.country);
          expect([match?.lat, match?.lon]).toEqual([placed.lat, placed.lon]);
        }
      }),
    );
  });
});

describe("REGION_POINT_TABLE", () => {
  const rows: PlacedRegion[] = Object.entries(REGION_POINT_TABLE).map(([key, [lat, lon, geonameId, name]]) => ({ key, lat, lon, geonameId, city: name }));

  it("is the text of regionPointsDataText, so a person did not change it by hand", async () => {
    const { readFileSync } = await import("node:fs");
    const file = readFileSync(new URL("./region-points-data.ts", import.meta.url), "utf8").replaceAll("\r\n", "\n");
    expect(file).toBe(regionPointsDataText(REGION_POINTS_SOURCES, rows));
  });

  it("has a point on WGS84 for each region of Vultr, Linode and Azure, and the source GeoNames under CC BY 4.0", () => {
    expect(rows.length).toBeGreaterThan(100);
    for (const item of rows) {
      expect(item.key).toMatch(/^(vultr|linode|azure)\/[a-z0-9-]+$/);
      expect(Math.abs(item.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(item.lon)).toBeLessThanOrEqual(180);
      expect(item.geonameId).toMatch(/^\d+$/);
    }
    expect(REGION_POINTS_SOURCES.find((source) => source.name.startsWith("GeoNames"))?.terms).toContain("CC BY 4.0");
  });

  it("gives a state or a country no point", () => {
    expect(regionPoint("azure", "westus2")).toBeUndefined();
    expect(regionPoint("azure", "westeurope")).toBeUndefined();
    expect(regionPoint("azure", "westcentralus")).toBeUndefined();
    expect(regionPoint("vultr", "no-such-region")).toBeUndefined();
  });

  it("puts the regions of one city at one point", () => {
    expect(regionPoint("vultr", "ewr")).toEqual(regionPoint("linode", "us-east"));
    expect(regionPoint("linode", "us-iad")).toEqual(regionPoint("linode", "us-iad-2"));
    expect(regionPoint("vultr", "lhr")).toEqual(regionPoint("azure", "uksouth"));
  });
});
