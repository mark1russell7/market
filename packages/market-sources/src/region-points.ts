/**
 * The point of the place of each region of a cloud provider (AL-201). The placement query groups two copies in one metro
 * by the distance between their points. The copies of one metro share its grid, its floods and its storms.
 *
 * - A provider names the place of each region: a city (Vultr), a label of a city and its state (Linode), or a
 *   physical location (the Azure documentation). No provider gives the latitude and the longitude.
 * - The point of a place is the point of the city with this name in the cities table of GeoNames (CC BY 4.0). With two
 *   cities of the name, it is the city with the most people.
 * - A place can name a division of its country (a state or a province), not a city. When a division has the name, and
 *   the city of the name is not in that division, the place is the division. Thus it gets no point. For example,
 *   Washington names the state, and the city Washington is in the District of Columbia.
 * - The city of a name in the division of the name is a city, for example Tokyo, Berlin and Quebec City.
 * - `regionPoint` gives the point of a region from the table `REGION_POINT_TABLE`. The script
 *   `scripts/region-points.ts` writes the table.
 */
import { REGION_POINT_TABLE, REGION_POINTS_SOURCES } from "./region-points-data.ts";

export { REGION_POINT_TABLE, REGION_POINTS_SOURCES };

/** One source of the table of the region points, with its terms and its attribution. */
export interface RegionPointsSource {
  /** The name of the source. */
  readonly name: string;
  /** The page or the file of the source. */
  readonly url: string;
  /** The day of the read, `YYYY-MM-DD`. */
  readonly read: string;
  /** The license or the terms of the source. */
  readonly terms: string;
  /** The text of the attribution. */
  readonly attribution: string;
}

/** One city of the cities table of GeoNames. */
export interface GeoNamesCity {
  /** The GeoNames id, digits only. */
  readonly geonameId: string;
  /** The name of the city. */
  readonly name: string;
  /** The keys of the name, the ASCII name and each alternate name (`placeKey`). */
  readonly keys: readonly string[];
  /** The ISO 3166-1 alpha-2 code of the country. */
  readonly country: string;
  /** The admin1 code of GeoNames in the country, for example `NJ`. */
  readonly admin1: string;
  /** The latitude on WGS84, in degrees. */
  readonly lat: number;
  /** The longitude on WGS84, in degrees. */
  readonly lon: number;
  /** The count of the people. */
  readonly population: number;
}

/** The place of one region, as its provider names it. */
export interface RegionPlace {
  /** The key of the region: `<provider>/<region id>`, for example `vultr/ams`. */
  readonly key: string;
  /** The ISO 3166-1 alpha-2 code of the country of the region. */
  readonly country: string;
  /** The name of the place. */
  readonly name: string;
  /** The admin1 code of GeoNames of the place, when the provider gives it. */
  readonly admin1?: string | undefined;
}

/** The city of a region whose provider names an area, with the reason. */
export interface RegionAlias {
  /** The name of the city. */
  readonly name: string;
  /** The admin1 code of GeoNames of the city. */
  readonly admin1?: string | undefined;
  /** The reason of the alias. */
  readonly reason: string;
}

/** The city of each region whose provider names an area, or whose name the two tables of GeoNames do not join. */
export const REGION_ALIASES: Readonly<Record<string, RegionAlias>> = {
  "vultr/ewr": { name: "Newark", admin1: "NJ", reason: "Vultr names the state New Jersey. The id ewr is the IATA code of the airport of Newark." },
  "vultr/sjc": { name: "San Jose", admin1: "CA", reason: "Vultr names the area Silicon Valley. The id sjc is the IATA code of the airport of San Jose." },
  "vultr/del": { name: "Delhi", reason: "Vultr names the area Delhi NCR. The id del is the IATA code of the airport of Delhi." },
  "azure/taiwannorth": { name: "Taipei", admin1: "04", reason: "The admin1 table of GeoNames names the division 03 Taipei, and its cities table puts the capital Taipei in the division 04." },
  "azure/japaneast": { name: "Tokyo", reason: "The Azure documentation names two places, Tokyo and Saitama. Saitama is in the metro of Tokyo." },
};

/** The point of one region, with its city. */
export interface PlacedRegion {
  /** The key of the region: `<provider>/<region id>`. */
  readonly key: string;
  /** The latitude on WGS84, in degrees. */
  readonly lat: number;
  /** The longitude on WGS84, in degrees. */
  readonly lon: number;
  /** The GeoNames id of the city. */
  readonly geonameId: string;
  /** The name of the city in GeoNames. */
  readonly city: string;
}

/** The result of `placeRegions`: the regions with a point, and the reason of each region with no point. */
export interface PlaceResult {
  readonly placed: readonly PlacedRegion[];
  readonly unplaced: readonly { readonly key: string; readonly reason: string }[];
}

/** This function gives the key of a name: no accents, lower case, one space between the words. */
export function placeKey(name: string): string {
  return name.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * This function reads the cities table of GeoNames (for example `cities15000.txt`): one row of 19 columns for each
 * place, divided by tabs. It keeps only the populated places (the feature class `P`). It skips a row with no id, no
 * country or no point.
 */
export function parseGeoNamesCities(text: string): GeoNamesCity[] {
  const cities: GeoNamesCity[] = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split("\t");
    if (cells.length < 15 || cells[6] !== "P") continue;
    const [geonameId = "", name = "", ascii = "", alternates = ""] = cells;
    const lat = Number(cells[4]);
    const lon = Number(cells[5]);
    const country = cells[8] ?? "";
    if (!/^\d+$/.test(geonameId) || !/^[A-Z]{2}$/.test(country) || cells[4] === "" || cells[5] === "" || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const keys = [...new Set([name, ascii, ...(alternates === "" ? [] : alternates.split(","))].map(placeKey).filter((key) => key !== ""))];
    cities.push({ geonameId, name, keys, country, admin1: cells[10] ?? "", lat, lon, population: Number(cells[14]) || 0 });
  }
  return cities;
}

/**
 * This function gives the place of a Linode region from its label. The label is `<city>, <code>`, and a city with
 * two regions has a number, for example `London 2, UK`. In the United States, the code is the code of the state.
 */
export function linodePlace(id: string, label: string, country: string): RegionPlace {
  const upper = country.toUpperCase();
  const trimmed = label.trim();
  const comma = trimmed.lastIndexOf(",");
  const code = comma < 0 ? "" : trimmed.slice(comma + 1).trim();
  const coded = /^[A-Z]{2}$/.test(code);
  // A loop, not a regular expression with `\s+\d+$`: that expression is slow on a label with many spaces.
  let city = (coded ? trimmed.slice(0, comma) : trimmed).trimEnd();
  let end = city.length;
  while (end > 0 && city.charCodeAt(end - 1) >= 48 && city.charCodeAt(end - 1) <= 57) end -= 1;
  if (end < city.length && end > 0 && /\s/.test(city.charAt(end - 1))) city = city.slice(0, end).trimEnd();
  const state = upper === "US" && coded ? code : undefined;
  return { key: `linode/${id}`, country: upper, name: city, ...(state === undefined ? {} : { admin1: state }) };
}

/**
 * This function gives the point of each region from the cities of GeoNames.
 *
 * @param places - The place of each region, as its provider names it
 * @param cities - The cities of GeoNames (`parseGeoNamesCities`)
 * @param divisions - The admin1 codes of the divisions of each name, by `<country>|<placeKey of the name>`
 * @param aliases - The city of each region whose provider names an area
 */
export function placeRegions(
  places: readonly RegionPlace[],
  cities: readonly GeoNamesCity[],
  divisions: ReadonlyMap<string, ReadonlySet<string>>,
  aliases: Readonly<Record<string, RegionAlias>> = REGION_ALIASES,
): PlaceResult {
  const index = new Map<string, GeoNamesCity[]>();
  for (const city of cities) for (const key of city.keys) {
    const id = `${city.country}|${key}`;
    const list = index.get(id);
    if (list === undefined) index.set(id, [city]);
    else list.push(city);
  }
  const placed: PlacedRegion[] = [];
  const unplaced: { key: string; reason: string }[] = [];
  for (const place of places) {
    const alias = aliases[place.key];
    const name = alias?.name ?? place.name;
    const admin1 = alias === undefined ? place.admin1 : alias.admin1;
    const key = placeKey(name);
    const found = (index.get(`${place.country}|${key}`) ?? [])
      .filter((city) => admin1 === undefined || city.admin1 === admin1)
      .sort((a, b) => b.population - a.population || Number(a.geonameId) - Number(b.geonameId))[0];
    if (found === undefined) {
      unplaced.push({ key: place.key, reason: `No city of GeoNames has the name "${name}" in ${admin1 === undefined ? place.country : `${place.country}-${admin1}`}.` });
      continue;
    }
    const division = admin1 === undefined ? divisions.get(`${place.country}|${key}`) : undefined;
    if (division !== undefined && !division.has(found.admin1)) {
      unplaced.push({ key: place.key, reason: `"${name}" names a division of ${place.country}, and the city ${found.name} is not in it.` });
      continue;
    }
    placed.push({ key: place.key, lat: found.lat, lon: found.lon, geonameId: found.geonameId, city: found.name });
  }
  placed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { placed, unplaced };
}

/** This function gives the admin1 codes of the divisions of each name, by `<country>|<placeKey of the name>`. */
export function divisionsOf(rows: readonly { readonly country: string; readonly code: string; readonly name: string }[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const row of rows) {
    const id = `${row.country}|${placeKey(row.name)}`;
    const set = map.get(id);
    if (set === undefined) map.set(id, new Set([row.code]));
    else set.add(row.code);
  }
  return map;
}

/** This function gives the text of the file `src/region-points-data.ts`. */
export function regionPointsDataText(sources: readonly RegionPointsSource[], placed: readonly PlacedRegion[]): string {
  return [
    "// This file is generated by `scripts/region-points.ts`. Do not edit it.",
    ...sources.map((source) => `// ${source.attribution}`),
    'import type { RegionPointsSource } from "./region-points.ts";',
    "",
    "/** The sources of `REGION_POINT_TABLE`, with their terms and their attribution. */",
    `export const REGION_POINTS_SOURCES: readonly RegionPointsSource[] = ${JSON.stringify(sources, null, 2)};`,
    "",
    "/** The point (latitude and longitude on WGS84), the GeoNames id and the city of each region, by `<provider>/<region id>`. */",
    "export const REGION_POINT_TABLE: Readonly<Record<string, readonly [lat: number, lon: number, geonameId: string, city: string]>> = {",
    ...placed.map((region) => `  ${JSON.stringify(region.key)}: [${String(region.lat)}, ${String(region.lon)}, ${JSON.stringify(region.geonameId)}, ${JSON.stringify(region.city)}],`),
    "};",
    "",
  ].join("\n");
}

/** This function gives the point of the place of a region on WGS84, or `undefined` for a region with no point. */
export function regionPoint(provider: string, region: string): { readonly lat: number; readonly lon: number } | undefined {
  const row = REGION_POINT_TABLE[`${provider}/${region}`];
  return row === undefined ? undefined : { lat: row[0], lon: row[1] };
}
