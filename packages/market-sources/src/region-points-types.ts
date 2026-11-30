/** The types of the data file `region-points-data.ts`. This module imports nothing, so the data file has no import cycle. */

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
