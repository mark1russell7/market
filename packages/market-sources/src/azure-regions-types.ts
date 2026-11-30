/** The types of the data file `azure-regions-data.ts`. This module imports nothing, so the data file has no import cycle. */

/** The source of a dataset of regions: the page, the date of the read, the terms and the attribution. */
export interface AzureRegionsSource {
  /** The address of the page of the list of the regions. */
  readonly page: string;
  /** The date of the read, as `YYYY-MM-DD`. */
  readonly read: string;
  /** The terms of the data. The page states no license. Thus the table keeps only facts, and no text of the page. */
  readonly terms: string;
  /** The attribution that each copy of the data keeps. */
  readonly attribution: string;
}
