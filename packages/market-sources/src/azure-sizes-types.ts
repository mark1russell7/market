/** The types of the data file `azure-sizes-data.ts`. This module imports nothing, so the data file has no import cycle. */

/** The source of a dataset of sizes: the repository, the commit, the folder, the license and the attribution. */
export interface AzureVmSizesSource {
  /** The GitHub repository of the documentation, as `owner/name`. */
  readonly repository: string;
  /** The commit of the repository that the generator read. */
  readonly commit: string;
  /** The folder of the size pages in the repository. */
  readonly path: string;
  /** The SPDX identifier of the license of the documentation. */
  readonly license: string;
  /** The address of the text of the license. */
  readonly licenseUrl: string;
  /** The date of the read, as `YYYY-MM-DD`. */
  readonly read: string;
  /** The attribution that each copy of the data keeps. */
  readonly attribution: string;
}
