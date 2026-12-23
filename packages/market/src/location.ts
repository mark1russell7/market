/**
 * The store of a seller: a place where a person can buy. It has the brands and the kinds of items that it carries,
 * and its open hours. Each fact has its source and the instant of the reading. The core names no seller and no place.
 */

import { inSchedule, scheduleProblems, type Calendars, type Schedule } from "@mark1russell7/algebra/clock";
import { parseOpeningHours } from "@mark1russell7/algebra/opening-hours";
import { parseLatLon, type LatLon } from "@mark1russell7/geo";
import { z } from "zod";
import { instantSchema, sellerSchema, textSchema, type Seller } from "./records.ts";

/** A fact with its source and the instant of its reading. */
export interface Cited<T> {
  readonly value: T;
  /** The source of the fact: an `https` URL, or the name of a source, for example `openstreetmap`. */
  readonly source: string;
  /** The instant of the reading, in UTC. */
  readonly at: string;
}

/** The kinds of the elements of OpenStreetMap. */
export const OSM_TYPES = ["node", "way", "relation"] as const;

/** An element of OpenStreetMap. */
export interface OsmRef {
  readonly type: (typeof OSM_TYPES)[number];
  readonly id: number;
}

/** The place of a store: a point on WGS84, with an optional element of OpenStreetMap and an address. */
export interface StorePlace {
  readonly point: LatLon;
  readonly osm?: OsmRef | undefined;
  readonly address?: string | undefined;
}

/** The open hours of a store: a schedule of `@mark1russell7/algebra/clock`, with the text that it comes from. */
export interface StoreHours {
  readonly schedule: Schedule;
  /** The text of the source, for example the `opening_hours` tag of OpenStreetMap. */
  readonly text?: string | undefined;
  /** The parts of the text that the parser skipped. With a problem, a person reads the text with the schedule. */
  readonly problems?: readonly string[] | undefined;
}

/** A store of a seller. An offer for a pickup or for a purchase in the store names it with `locationId`. */
export interface SellerLocation {
  /** The id of the store. An offer names it with `locationId`. */
  readonly id: string;
  /** The seller that has the store. */
  readonly seller: Seller;
  /** The name of the store. */
  readonly name: string;
  /** The place of the store, with its source. */
  readonly place: Cited<StorePlace>;
  /** The brands that the store carries. */
  readonly brands?: Cited<readonly string[]> | undefined;
  /** The kinds of items that the store carries, for example `jewelry` or `water.bottled`. */
  readonly kinds?: Cited<readonly string[]> | undefined;
  /** The opening hours of the store, with their source. */
  readonly hours?: Cited<StoreHours> | undefined;
}

/** This schema accepts the source of a fact: an `https` URL, or a name of small letters, digits, dots and hyphens. */
const citationSourceSchema: z.ZodType<string> = z.union([
  z.url({ protocol: /^https$/ }),
  z.string().regex(/^[a-z][a-z0-9.-]*$/, "The source is an https URL, or a name of small letters, digits, dots and hyphens."),
]);

/** This function gives the schema of a fact with its source and the instant of its reading. */
export function citedSchema<T>(value: z.ZodType<T>): z.ZodType<Cited<T>> {
  return z.strictObject({ value, source: citationSourceSchema, at: instantSchema });
}

/** This schema accepts a point on WGS84 with a latitude from -90 to 90 and a normalized longitude. */
const pointSchema: z.ZodType<LatLon> = z.strictObject({ lat: z.number(), lon: z.number() }).superRefine((point, context) => {
  const read = parseLatLon(point);
  if (read.tag === "err") context.addIssue({ code: "custom", message: read.error.message });
  else if (read.value.lon !== point.lon) context.addIssue({ code: "custom", message: "The longitude is not from -180 to less than 180.", path: ["lon"] });
});

/** This schema accepts the place of a store. */
export const storePlaceSchema: z.ZodType<StorePlace> = z.strictObject({
  point: pointSchema,
  osm: z.strictObject({ type: z.enum(OSM_TYPES), id: z.int().positive() }).optional(),
  address: textSchema.optional(),
});

/** This schema accepts a schedule that has no problem by `scheduleProblems` of `@mark1russell7/algebra/clock`. */
const scheduleSchema: z.ZodType<Schedule> = z
  .strictObject({ zone: z.string(), rules: z.array(z.record(z.string(), z.unknown())) })
  .superRefine((schedule, context) => {
    for (const problem of scheduleProblems(schedule as Schedule)) context.addIssue({ code: "custom", message: problem });
  }) as unknown as z.ZodType<Schedule>;

/** This schema accepts the open hours of a store. */
export const storeHoursSchema: z.ZodType<StoreHours> = z.strictObject({
  schedule: scheduleSchema,
  text: textSchema.optional(),
  problems: z.array(textSchema).optional(),
});

/** This schema accepts a store of a seller. */
export const sellerLocationSchema: z.ZodType<SellerLocation> = z.strictObject({
  id: textSchema,
  seller: sellerSchema,
  name: textSchema,
  place: citedSchema(storePlaceSchema),
  brands: citedSchema(z.array(textSchema)).optional(),
  kinds: citedSchema(z.array(textSchema)).optional(),
  hours: citedSchema(storeHoursSchema).optional(),
});

/** The facts of one element of OpenStreetMap, as a search of OpenStreetMap (for example Overpass) gives them. */
export interface OsmElement {
  /** The element, as `node/123`, `way/45` or `relation/6`. */
  readonly id: string;
  readonly point: LatLon;
  /** The tags of the element, for example `name`, `brand`, `shop`, `opening_hours` and `addr:street`. */
  readonly tags: Readonly<Record<string, string>>;
}

/** The options of `locationFromOsm`. */
export interface LocationFromOsmOptions {
  /** The instant of the reading of the element, in UTC. */
  readonly at: string;
  /** The IANA time zone of the store, for its open hours. */
  readonly zone: string;
}

/** The source name of the facts of OpenStreetMap. */
export const OSM_SOURCE = "openstreetmap";

/** This function gives the element of a text as `node/123`, or `undefined` for a different text. */
export function parseOsmRef(text: string): OsmRef | undefined {
  const match = /^(node|way|relation)\/([1-9][0-9]*)$/.exec(text);
  if (match === null) return undefined;
  const id = Number(match[2]);
  return Number.isSafeInteger(id) ? { type: match[1] as OsmRef["type"], id } : undefined;
}

/** This function gives the trimmed value of a tag, or `undefined` for a tag that is missing or blank. */
function tagText(tags: Readonly<Record<string, string>>, key: string): string | undefined {
  const value = tags[key]?.trim();
  return value === undefined || value === "" ? undefined : value;
}

/** This function gives the values of a tag. A semicolon separates the values of one tag in OpenStreetMap. */
function tagValues(tags: Readonly<Record<string, string>>, key: string): string[] {
  const values = (tags[key] ?? "").split(";").map((value) => value.trim());
  return [...new Set(values.filter((value) => value !== ""))];
}

/** This function gives the address of the `addr:*` tags, as "1 Main Street, City, ST 12345", or `undefined`. */
function osmAddress(tags: Readonly<Record<string, string>>): string | undefined {
  const street = [tagText(tags, "addr:housenumber"), tagText(tags, "addr:street")].filter((part) => part !== undefined).join(" ");
  const region = [tagText(tags, "addr:state"), tagText(tags, "addr:postcode")].filter((part) => part !== undefined).join(" ");
  const parts = [street, tagText(tags, "addr:city"), region].filter((part) => part !== undefined && part !== "");
  return parts.length === 0 ? undefined : parts.join(", ");
}

/**
 * This function gives the store record of an element of OpenStreetMap. The source of each fact is `openstreetmap`.
 *
 * - The id is `osm:` and the element. The name is the `name` tag, else the `brand` tag, else the element.
 * - The seller is the brand: its id is the `brand:wikidata` tag, and its name is the `brand` tag, else the `operator` tag.
 * - The brands come from the `brand` tag, and the kinds from the `shop` tag.
 * - The hours come from the `opening_hours` tag, in the time zone of the options. The parts that the parser skips are
 *   the problems of the hours.
 *
 * OpenStreetMap tells what a store is, not what it has in stock. Check the result with `sellerLocationSchema`.
 */
export function locationFromOsm(element: OsmElement, options: LocationFromOsmOptions): SellerLocation {
  const { tags } = element;
  const cite = <T>(value: T): Cited<T> => ({ value, source: OSM_SOURCE, at: options.at });
  const osm = parseOsmRef(element.id);
  const address = osmAddress(tags);
  const brand = tagText(tags, "brand");
  const sellerId = tagText(tags, "brand:wikidata");
  const sellerName = brand ?? tagText(tags, "operator");
  const brands = tagValues(tags, "brand");
  const kinds = tagValues(tags, "shop");
  const hoursText = tagText(tags, "opening_hours");
  const parsed = hoursText === undefined ? undefined : parseOpeningHours(hoursText, options.zone);
  return {
    id: `osm:${element.id}`,
    seller: { ...(sellerId !== undefined ? { id: sellerId } : {}), ...(sellerName !== undefined ? { name: sellerName } : {}) },
    name: tagText(tags, "name") ?? brand ?? element.id,
    place: cite({ point: element.point, ...(osm !== undefined ? { osm } : {}), ...(address !== undefined ? { address } : {}) }),
    ...(brands.length > 0 ? { brands: cite(brands) } : {}),
    ...(kinds.length > 0 ? { kinds: cite(kinds) } : {}),
    ...(parsed !== undefined && hoursText !== undefined
      ? { hours: cite({ schedule: parsed.schedule, text: hoursText, ...(parsed.problems.length > 0 ? { problems: [...parsed.problems] } : {}) }) }
      : {}),
  };
}

/**
 * This function tells if a store is open at an instant, in milliseconds from the epoch. The calendars give the dates
 * of `PH` and `SH`. It gives `undefined` when the store has no hours, or for a bad schedule or instant.
 */
export function locationOpenAt(location: SellerLocation, instant: number, calendars?: Calendars): boolean | undefined {
  return location.hours === undefined ? undefined : inSchedule(instant, location.hours.value.schedule, calendars);
}
