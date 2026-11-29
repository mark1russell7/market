/**
 * This script makes `src/region-points-data.ts`: the point of the place of each region of Vultr, Linode and Azure.
 *
 * - The places: the lists `GET /v2/regions` of Vultr and `GET /v4/regions` of Linode (no key), through the polite send
 *   of `polite-crawler`. The Azure places come from the table of the Azure regions (`src/azure-regions-data.ts`).
 * - The points: the cities table of GeoNames, `cities15000.txt` from https://download.geonames.org/export/dump/
 *   (CC BY 4.0). The script reads a copy that a person downloads, from its path.
 * - The divisions: the admin1 table of GeoNames in `@mark1russell7/geo/admin1`.
 * - The table keeps no text of the provider lists: only the id of each region, and the point and the name of its
 *   GeoNames city.
 *
 * Start: `node scripts/region-points.ts <path of cities15000.txt>` in the package folder.
 */
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { ADMIN1 } from "@mark1russell7/geo/admin1";
import { HostScheduler, realClock } from "polite-crawler/politeness";
import { AZURE_REGION_TABLE, AZURE_REGIONS_SOURCE } from "../src/azure-regions.ts";
import { redact, send, type Transport } from "../src/client.ts";
import { divisionsOf, linodePlace, parseGeoNamesCities, placeRegions, regionPointsDataText, type RegionPlace, type RegionPointsSource } from "../src/region-points.ts";

const USER_AGENT = "market-sources";
const VULTR = "https://api.vultr.com/v2/regions?per_page=500";
const LINODE = "https://api.linode.com/v4/regions?page_size=500";
const GEONAMES = "https://download.geonames.org/export/dump/cities15000.zip";

const file = process.argv[2];
if (file === undefined) throw new Error("Give the path of cities15000.txt.");

const transport: Transport<AbortSignal> = async (exchange, signal) => {
  const init: RequestInit = { method: exchange.method, headers: { ...exchange.headers, "user-agent": USER_AGENT }, body: exchange.body, redirect: "manual" };
  const answer = await fetch(exchange.url, signal === undefined ? init : { ...init, signal });
  return { status: answer.status, statusText: answer.statusText, headers: Object.fromEntries(answer.headers), body: await answer.text() };
};
const pace = { scheduler: new HostScheduler(realClock, 2), now: realClock.now };

/** This function reads one list of the regions of a provider. */
async function list(url: string, what: string): Promise<unknown> {
  const host = new URL(url).host;
  const input = { source: host, host, minIntervalMs: 2000, what, secrets: [], redact, exchange: { method: "GET" as const, url, headers: {}, body: null } };
  const answer = await send(pace, transport, input, undefined);
  if (answer.reply.status !== 200) throw new Error(`${host} answered ${String(answer.reply.status)} to ${what}.`);
  return JSON.parse(answer.reply.body) as unknown;
}

const rows = (value: unknown, field: string): Record<string, unknown>[] => {
  const items = (value as Record<string, unknown> | null)?.[field];
  if (!Array.isArray(items)) throw new Error(`The list has no field ${field}.`);
  return items as Record<string, unknown>[];
};
const text = (value: unknown): string => (typeof value === "string" ? value : "");

const places: RegionPlace[] = [];
for (const row of rows(await list(VULTR, "the list of the Vultr regions"), "regions")) {
  places.push({ key: `vultr/${text(row["id"])}`, country: text(row["country"]).toUpperCase(), name: text(row["city"]) });
}
for (const row of rows(await list(LINODE, "the list of the Linode regions"), "data")) {
  places.push(linodePlace(text(row["id"]), text(row["label"]), text(row["country"])));
}
for (const [region, [country, place]] of Object.entries(AZURE_REGION_TABLE)) places.push({ key: `azure/${region}`, country, name: place });

const cities = parseGeoNamesCities(readFileSync(file, "utf8"));
const result = placeRegions(places, cities, divisionsOf(ADMIN1));
const day = new Date().toISOString().slice(0, 10);
const fileDay = statSync(file).mtime.toISOString().slice(0, 10);
const sources: RegionPointsSource[] = [
  {
    name: "GeoNames, cities15000",
    url: GEONAMES,
    read: fileDay,
    terms: "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). The change: only the cities of the regions, with their point, id and name.",
    attribution: `The point, the id and the name of each city come from the cities table of GeoNames (https://www.geonames.org/), ${GEONAMES}, read on ${fileDay}, under CC BY 4.0.`,
  },
  {
    name: "Vultr API, GET /v2/regions",
    url: VULTR,
    read: day,
    terms: "The table keeps no text of the list: only the id of each region and the city of its place.",
    attribution: `The city of each Vultr region comes from the list of the regions of the Vultr API, ${VULTR}, read on ${day}.`,
  },
  {
    name: "Linode API, GET /v4/regions",
    url: LINODE,
    read: day,
    terms: "The table keeps no text of the list: only the id of each region and the city of its place.",
    attribution: `The city of each Linode region comes from the list of the regions of the Linode API, ${LINODE}, read on ${day}.`,
  },
  {
    name: "Azure documentation, the list of the regions",
    url: AZURE_REGIONS_SOURCE.page,
    read: AZURE_REGIONS_SOURCE.read,
    terms: AZURE_REGIONS_SOURCE.terms,
    attribution: AZURE_REGIONS_SOURCE.attribution,
  },
];
writeFileSync(new URL("../src/region-points-data.ts", import.meta.url), regionPointsDataText(sources, result.placed));
console.log(JSON.stringify({ places: places.length, placed: result.placed.length, unplaced: result.unplaced.length }));
for (const item of result.unplaced) console.log(`${item.key}: ${item.reason}`);
