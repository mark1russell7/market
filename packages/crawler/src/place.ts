import { homedir } from "node:os";
import { join } from "node:path";
import { parseLatLon } from "@mark1russell7/geo";
import type { KrogerPlace } from "@mark1russell7/market-sources";

/**
 * The place file: `~/.market/home-place.json`. It is input data of the user, and it stays out of each repository.
 * It holds a ZIP code, `{"zipCode": "12345"}`, or a point in degrees on WGS84, `{"lat": 39.1, "lon": -84.5}`.
 * A ZIP code tells the API less than a point.
 */
export function placeFile(home: string = homedir()): string {
  return join(home, ".market", "home-place.json");
}

/**
 * The result of a read of a place file. With `ok`, `words` has the text forms of the values. The crawler removes
 * them from each message, as it removes the keys. A problem names a field, and does not show a value.
 */
export type PlaceResult =
  | { readonly ok: true; readonly place: KrogerPlace; readonly words: readonly string[] }
  | { readonly ok: false; readonly problems: readonly string[] };

const ZIP = /^\d{5}$/;

/** This function reads the text of a place file. It does not throw, and no problem shows a value of the file. */
export function parsePlace(text: string): PlaceResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, problems: ["The place file is not JSON."] };
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { ok: false, problems: ["The place file is not an object."] };
  const fields = Object.keys(data).sort().join(",");
  if (fields === "zipCode") {
    const zipCode = (data as { zipCode: unknown }).zipCode;
    if (typeof zipCode !== "string" || !ZIP.test(zipCode)) return { ok: false, problems: ["The field zipCode of the place file is not a text of 5 digits."] };
    return { ok: true, place: { zipCode }, words: [zipCode] };
  }
  if (fields === "lat,lon") {
    const point = parseLatLon(data);
    // The message of a GeoError shows the value, so the problem gives only its code.
    if (point.tag !== "ok") return { ok: false, problems: [`The point of the place file is not valid (${point.error.code}).`] };
    const { lat, lon } = data as { lat: number; lon: number };
    return { ok: true, place: { point: point.value }, words: [String(lat), String(lon), String(point.value.lat), String(point.value.lon)] };
  }
  return { ok: false, problems: ["The place file has the field zipCode, or the fields lat and lon, and no other field."] };
}
