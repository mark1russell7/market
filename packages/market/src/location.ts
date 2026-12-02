/**
 * The store of a seller: a place where a person can buy. It has the brands and the kinds of items that it carries,
 * and its open hours. Each fact has its source and the instant of the reading. The core names no seller and no place.
 */

import { inSchedule, scheduleProblems, type Calendars, type Schedule } from "@mark1russell7/algebra/clock";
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
  readonly id: string;
  readonly seller: Seller;
  readonly name: string;
  readonly place: Cited<StorePlace>;
  /** The brands that the store carries. */
  readonly brands?: Cited<readonly string[]> | undefined;
  /** The kinds of items that the store carries, for example `jewelry` or `water.bottled`. */
  readonly kinds?: Cited<readonly string[]> | undefined;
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

/**
 * This function tells if a store is open at an instant, in milliseconds from the epoch. The calendars give the dates
 * of `PH` and `SH`. It gives `undefined` when the store has no hours, or for a bad schedule or instant.
 */
export function locationOpenAt(location: SellerLocation, instant: number, calendars?: Calendars): boolean | undefined {
  return location.hours === undefined ? undefined : inSchedule(instant, location.hours.value.schedule, calendars);
}
