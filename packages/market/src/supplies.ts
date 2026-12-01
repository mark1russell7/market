import { checkSources, checkUnits, type CitedUnit, type Finding, type FindingCode, type GateOptions, type Source } from "@mark1russell7/guidebook";
import { canonicalUnit, convertible, divide, kindOf, multiply, quantity, rationals, UnitError, valueIn, whyNotConvertible, type Quantity } from "@mark1russell7/quantity";
import { isRecord } from "@mark1russell7/optional/read";
import { latestAverages, monthSchema, type AveragePrice } from "./average.ts";
import { moneyOf } from "./records.ts";
import type { Observation, PartWant } from "./offers.ts";
import { buyCandidates, type BuyCandidate, type CandidateOptions, type ProductWant } from "./order.ts";

/*
 * This module is the format and the gate of a catalog of supplies: the products that a household keeps for an
 * emergency, the resource and the amount that one unit gives, and its shelf life. Each value has a cited fact, the
 * definition of the product, or an explicit no read. The facts and their sources are the records of
 * `@mark1russell7/guidebook`, and its gate examines them. The module names no person and no place.
 */

/** The format of a catalog of supplies. */
export const SUPPLY_FORMAT = "supply-catalog/1";

/** The kinds of the supplies. Since 0.12.0, the kind `protection` holds the respirators, their filters and cartridges, and the materials to seal a room. */
export const SUPPLY_KINDS = ["water", "food", "power", "light", "heat", "first-aid", "communication", "protection"] as const;

/** A kind of a supply. */
export type SupplyKind = (typeof SUPPLY_KINDS)[number];

/** A value that no source gives yet. The reason tells what is missing. */
export interface NoRead {
  readonly read: false;
  readonly why: string;
}

/**
 * An amount with its reason. The reason is one of four:
 *
 * - A cited fact: the `id` of a unit of the catalog with the use `fact`.
 * - The definition of the product, for example the 1 gal of a jug of 1 gal.
 * - A rate of a cited fact times an amount of the product, in the field `scaled`. An example is 365 kcal in 100 g times 1 kg.
 * - The size of the product, with `size: true`. The size has its own reason, and the gate compares the two amounts. An
 *   example is the gift of 1 kg of a package of 1 kg of rice.
 */
export type CitedAmount =
  | { readonly read: true; readonly amount: number; readonly unit: string; readonly fact: string; readonly definition?: never; readonly scaled?: never; readonly size?: never }
  | { readonly read: true; readonly amount: number; readonly unit: string; readonly definition: string; readonly fact?: never; readonly scaled?: never; readonly size?: never }
  | { readonly read: true; readonly amount: number; readonly unit: string; readonly scaled: ScaledReason; readonly fact?: never; readonly definition?: never; readonly size?: never }
  | { readonly read: true; readonly amount: number; readonly unit: string; readonly size: true; readonly fact?: never; readonly definition?: never; readonly scaled?: never };

/**
 * The reason of an amount that is a rate times an amount, for example the food energy of a package. The rate is a
 * cited fact. The amount that the rate applies to has its own reason: a fact, a definition of the product or its size.
 * The gate calculates the product, and the amount must be equal to it.
 */
export interface ScaledReason {
  /** The rate: `amount` of `unit` in `per`, for example 365 kcal in 100 g. `fact` is the `id` of the fact that gives it. */
  readonly rate: { readonly amount: number; readonly unit: string; readonly per: { readonly amount: number; readonly unit: string }; readonly fact: string };
  /** The amount that the rate applies to, for example 1 kg, with a fact, a definition or the size of the product. */
  readonly of:
    | { readonly amount: number; readonly unit: string; readonly fact: string; readonly definition?: never; readonly size?: never }
    | { readonly amount: number; readonly unit: string; readonly definition: string; readonly fact?: never; readonly size?: never }
    | { readonly amount: number; readonly unit: string; readonly size: true; readonly fact?: never; readonly definition?: never };
}

/**
 * A resource that a supply gives, with its unit and its kind, for example `water.stored` in `L` of the kind `water`. The
 * codes are the resource codes of a store. The kind tells which gifts in a unit of energy are food energy. A gift of
 * `food.no-cook` in kcal is food energy, and a gift of `energy.battery` in Wh is not.
 */
export interface SupplyResource {
  readonly code: string;
  readonly unit: string;
  readonly title: string;
  readonly kind: SupplyKind;
  /**
   * The energy that the combustion of a fuel gives, for example the heat of combustion of `fuel.propane`. A resource
   * with no cited value has no field `fuelEnergy`. `fuelEnergyPerMass` gives the value in `kJ/kg`.
   */
  readonly fuelEnergy?: FuelEnergy | undefined;
  /**
   * The food energy of a mass of a food, for example 347 kcal in 100 g of dry pinto beans. Only a resource of the kind
   * `food` with a unit of mass has it. It is the one table of the food energy of each food: a garden harvest and a
   * product use the same rate. A product of one food resource with this field cites the same fact for its energy.
   * `foodEnergyPerMass` gives the value in `kcal/kg`. Since 0.11.10.
   */
  readonly foodEnergy?: CitedRate | undefined;
  /**
   * The cook facts of a fresh food, for example the boil time of fresh potatoes. A garden harvest is a resource, not a
   * product, so its cook facts are on the resource. Only a resource of the kind `food` with a unit of mass has them.
   * Since 0.12.2.
   */
  readonly cook?: CookFacts | undefined;
  /**
   * The raw use of the food: if people eat it raw, with its fact, or a no read. Only a resource of the kind `food` has it. A food
   * that people do not eat raw needs a cook before a layer counts its food energy. `eatenRaw` gives the value.
   * Since 0.12.2.
   */
  readonly raw?: RawUse | NoRead | undefined;
}

/**
 * A rate with its fact: `amount` of `unit` in `per`, for example 2 cup of water in 1 cup of dry rice. The two amounts
 * are the values that the source gives, so the record keeps them as they are.
 */
export interface CitedRate {
  readonly amount: number;
  readonly unit: string;
  readonly per: { readonly amount: number; readonly unit: string };
  /** The `id` of the fact that gives the rate. */
  readonly fact: string;
}

/** A time from `low` to `high` with its fact, for example 15 to 18 min. A source with one value gives the same value two times. */
export interface CitedSpan {
  readonly low: number;
  readonly high: number;
  readonly unit: string;
  /** The `id` of the fact that gives the time. */
  readonly fact: string;
  /**
   * The mass of the dry food that the time is for, since 0.12.4. Only a cook time has it. A time with no `per` is the time of one pot.
   * A time with `per` grows with the mass of the food. For example, a skillet bread cooks one piece after the other.
   */
  readonly per?: { readonly amount: number; readonly unit: string } | undefined;
}

/** The raw use of a food: if people eat it raw, with the `id` of the fact that tells it. Since 0.12.2. */
export interface RawUse {
  readonly read: true;
  /** `true` when people eat the food raw. `false` when the source tells to eat it cooked. */
  readonly eaten: boolean;
  /** The `id` of the fact that gives the use. */
  readonly fact: string;
}

/** The two values of the heat of combustion. The higher value includes the heat of the water vapor that condenses. */
export const HEATING_VALUES = ["higher", "lower"] as const;

/** A value of the heat of combustion: `higher` or `lower`. */
export type HeatingValue = (typeof HEATING_VALUES)[number];

/**
 * The energy of a fuel: an energy in a mass, for example 2219.2 kJ in 44.0956 g of propane (1 mol). The field `heating`
 * tells if the value is the higher or the lower heat of combustion.
 */
export interface FuelEnergy extends CitedRate {
  readonly heating: HeatingValue;
}

/**
 * The cited facts to cook a dry food. Each field is optional. A product with no cited fact for a field has no such field.
 *
 * - `water`: the water to cook the food, in a volume, for each volume or mass of the dry food.
 * - `soak`: the water of the cold soak, in a volume, for each volume or mass of the dry food. The food stands in cold
 *   water before it cooks. The cook discards this water, so it is a second draw on the stored water. A soak with no heat
 *   needs no fuel.
 * - `quickSoak`: the quick soak, since 0.10.1. Its water boils for a time, and then the food stands in it off the heat.
 *   The soak water boils, so it needs heat and fuel. The cook discards this water, as for `soak`.
 * - `bulk`: the mass of a volume of the dry food. It converts a water rate for each volume to a rate for each mass.
 * - `piece`: the mass of one piece of the food, since 0.12.5. It converts a water rate for each count of pieces to a rate for
 *   each mass. For example, a recipe boils 4 potatoes in 2 cups of water, and one potato is 170 g.
 * - `time`: the time on the heat after the water boils, for a cook after a soak. The heat to boil the water is not in
 *   this time. A time with the field `per` is for that mass of the dry food, not for one pot. `cookTimeMass` gives that mass.
 * - `unsoakedTime`: the time on the heat after the water boils, for a cook with no soak, since 0.10.1.
 * - `unsoakedWater`: the water to cook the food with no soak, in a volume, for each volume or mass of the dry food, since 0.10.3.
 *   The field `water` stays the cook water after a soak. An unsoaked food takes up more water in the pot, so the two are different facts.
 *
 * `cookWater`, `unsoakedCookWater`, `soakWater` and `quickSoakWater` give the water in `L/kg` of dry food.
 */
export interface CookFacts {
  readonly water?: CitedRate | undefined;
  readonly soak?: CitedRate | undefined;
  readonly quickSoak?: QuickSoak | undefined;
  readonly bulk?: CitedRate | undefined;
  readonly piece?: CitedRate | undefined;
  readonly time?: CitedSpan | undefined;
  readonly unsoakedTime?: CitedSpan | undefined;
  readonly unsoakedWater?: CitedRate | undefined;
}

/**
 * The quick soak of a dry food. The rate is the soak water, in a volume, for each volume or mass of the dry food, as the
 * rate of `soak`. The soak water boils for the time `boil`. The food then stands in the water off the heat for the time
 * `stand`. The two times are in a unit that converts to `min`.
 */
export interface QuickSoak extends CitedRate {
  /** The time that the soak water stays at a boil. The heat to boil the water is not in this time. */
  readonly boil: CitedSpan;
  /** The time that the food stands in the soak water off the heat. */
  readonly stand?: CitedSpan | undefined;
}

/**
 * The bounds of a cited stove rate. `least`: the true rate is this value or more. `most`: the true rate is this value
 * or less.
 */
export const RATE_BOUNDS = ["least", "most"] as const;

/** A bound of a cited stove rate. */
export type RateBound = (typeof RATE_BOUNDS)[number];

/**
 * The fuel rate of a stove, with its bound. For example, a page that gives a burn time of "up to 1 h" gives the least
 * fuel rate, so the rate has `bound: "least"`. A rate with no field `bound` is the cited value with no bound.
 * A reader that takes the rate as the value must take only a rate with no bound.
 */
export interface StoveRate extends CitedRate {
  readonly bound?: RateBound | undefined;
}

/**
 * The boil yield of a stove: the volume of water that a mass of fuel boils, for example 16 L for each 227 g canister.
 * `start` is the temperature of the water at the start, with its fact.
 * `end` is the boil point at the site of the test, with its fact. Water boils at 100 °C at sea level, and below 100 °C at a high place.
 * A source that names no site gives no end, and the field stays absent.
 * A maker test is in calm air from a warm start, so it gives the most yield, and the yield has `bound: "most"`.
 * A colder start of the test gives less fuel, so a yield with no cited start gives no read.
 */
export interface StoveYield extends StoveRate {
  readonly start?: BoilTemperature | undefined;
  readonly end?: BoilTemperature | undefined;
}

/** A temperature of the water in a boil test, in °C, with its fact. */
export interface BoilTemperature {
  readonly celsius: number;
  readonly fact: string;
}

/**
 * The cited facts of a product that spoils after its container is opened, for example ready-to-feed infant formula.
 *
 * - `container`: the amount of one sealed container. Its unit converts to the unit of the size. A unit of the product
 *   holds a whole count of containers.
 * - `noCold`: the `id` of the fact that tells the use of an opened container with no cold storage. The content of an
 *   opened container serves one use, and the rest is waste.
 */
export interface OpenedFacts {
  readonly container: CitedAmount | NoRead;
  readonly noCold: string;
}

/**
 * The cited facts of a stove. `fuel` is the code of the resource that the stove burns, for example `fuel.butane`.
 *
 * - `rate`: the fuel that the stove burns in a time at its full heat. It is an energy in a time, for example 15000 BTU
 *   in 1 h. It can also be a mass in a time, for example 227 g in 90 min for one canister. A stove with no cited rate has no field `rate`.
 *   A burn time of "up to" a time gives the least rate, so the rate has `bound: "least"`. A burn time of "approximately" a time has no bound.
 * - `boil`: the water that a mass of fuel boils, from a cited start temperature. A boil test of a maker gives the most
 *   yield, so the yield has `bound: "most"`. A stove with no cited yield has no field `boil`.
 * - `adverse`: the factor of more boil fuel than the calm boil yield in cold, snow melt and wind, from a cited source.
 *   A source that gives a typical range, for example "3 to 4 times", gives `typical`. A typical range is not a bound.
 * - `heating`: the heating value of a rate in an energy. Ratings in BTU/h usually give the higher value. A rate in a mass
 *   has no heating value.
 */
export interface StoveFacts {
  readonly fuel: string;
  readonly rate?: StoveRate | undefined;
  readonly boil?: StoveYield | undefined;
  readonly adverse?: StoveFactor | undefined;
  readonly heating?: HeatingValue | undefined;
}

/**
 * The cited facts of a device that runs on cells, for example a radio or a flashlight.
 *
 * - `need`: the code of the need that the device gives, in hours, for example `alert.watch` or `light.see`.
 * - `battery`: the code of the resource of its cells, in a count, for example `battery.aa`.
 * - `run`: the run time on a count of cells, in the mode of the need, for example 48 h on 3 `{each}`. A device with no cited run time has a no read.
 *
 * The rate of a device is a fact of the device. The daily need is not in the catalog.
 */
export interface DeviceFacts {
  readonly need: string;
  readonly battery: string;
  readonly run: CitedRate | NoRead;
}

/**
 * A typical range of a factor from a cited source, for example "3 to 4 times". `low` is 1 or more, and `high` is `low` or more.
 * The range makes no claim of a ceiling or a floor: a value outside the range is possible.
 */
export interface FactorRange {
  readonly low: number;
  readonly high: number;
}

/**
 * The factor of more fuel than a calm test, from a cited source. For example, cold, snow melt and wind can need 3 to 4 times the fuel of a canister stove.
 * - `factor` is a finite number of 1 or more: the value that a reader takes.
 * - `bound` is optional, as on a stove rate.
 * - `typical` is optional: the typical range of the source. `factor` is in the range. A factor with `typical` has no bound.
 */
export interface StoveFactor {
  readonly factor: number;
  readonly bound?: RateBound | undefined;
  readonly typical?: FactorRange | undefined;
  readonly fact: string;
}

/** The gift of one unit of a product: an amount of one resource, or no read. */
export interface SupplyGift {
  readonly resource: string;
  readonly amount: CitedAmount | NoRead;
}

/**
 * The shelf life of a product: a cited amount of time, the `id` of a product of the FoodKeeper data of USDA FSIS, or no read.
 * The entry `/foodkeeper` of `@mark1russell7/stock` gives the due rule of a FoodKeeper product.
 */
export type ShelfLife = CitedAmount | { readonly read: true; readonly foodKeeper: number } | NoRead;

/**
 * The join of a product to a series of average prices. It names the source and the series. It also gives the amount
 * of the item of the series in one unit of the product. For example, 1 kg of dry rice is the amount of a series of
 * rice in USD/lb.
 */
export interface AverageJoin {
  readonly read: true;
  /** The source of the average prices, for example `bls-ap`. */
  readonly source: string;
  /** The id of the series in the source, for example `APU0000701312`. */
  readonly series: string;
  /** The amount of the item of the series in one unit of the product, with its reason. */
  readonly per: CitedAmount;
}

/** A product of the catalog. */
export interface SupplyProduct {
  readonly id: string;
  readonly title: string;
  readonly kind: SupplyKind;
  /** The part that the offers of a seller must match. A product with no part has no offer, so it has no price. */
  readonly want?: PartWant | undefined;
  /** The resources that one unit gives. A product that gives no stored resource, for example a radio, gives none. */
  readonly gives: readonly SupplyGift[];
  /** The `id` of a fact that tells why a kit has the product, for example the kit list of a public agency. */
  readonly basis?: string | undefined;
  /**
   * The no read of the basis: no source that the catalog read names the product for a kit. The reason tells what is
   * missing. A product with this field and no gift gets a warning, not the error `supplies-basis`.
   */
  readonly noBasis?: NoRead | undefined;
  /**
   * The ids of more cited facts of the product, for example a license rule, the channels or the radio band. A reader
   * shows them with the product. The gate examines each id.
   */
  readonly notes?: readonly string[] | undefined;
  /**
   * The count of units for each person of the household, in one bare count unit, for example 1 `{each}` of a sleeping
   * bag. A product with no field `perPerson` is one for the household. `kitMax` gives the count of units from it.
   */
  readonly perPerson?: CitedAmount | undefined;
  /**
   * The count of persons that the count `perPerson` is for, a whole number of 1 or more. The default is 1. Example: 1
   * tent for each 3 persons is `perPerson` 1 `{each}` and `forPersons` 3. A decimal cannot hold 1/3, and this field can.
   * The fact of `perPerson` gives this count too.
   */
  readonly forPersons?: number | undefined;
  /** The food energy of one unit, in a unit of energy. A cooking converter gives it. */
  readonly energy?: CitedAmount | NoRead | undefined;
  /**
   * The amount of one unit as sold: a mass, a volume or a count, for example 1 kg, 530 g or 1 gal.
   * A product with no known size has no field `size`. A no read is for a product that has a size, when the source
   * of the size is not read yet, for example a label.
   */
  readonly size?: CitedAmount | NoRead | undefined;
  readonly shelf: ShelfLife;
  /**
   * The series of average prices that gives the price of one unit, or no read with the reason. A product with no join
   * and no part has no price.
   */
  readonly average?: AverageJoin | NoRead | undefined;
  /** The cited facts to cook a dry food: the water, the bulk mass and the time. Only a product of the kind food has them. */
  readonly cook?: CookFacts | undefined;
  /** The cited facts of a stove: its fuel and its fuel rate. */
  readonly stove?: StoveFacts | undefined;
  /** The cited facts of a device that runs on cells: its need, its cells and its run time. */
  readonly device?: DeviceFacts | undefined;
  /** The cited facts of an opened container: the amount of one container and its use with no cold storage. */
  readonly opened?: OpenedFacts | undefined;
}

/** A catalog of supplies: the sources, the cited facts, the resources and the products. */
export interface SupplyCatalog {
  readonly format: typeof SUPPLY_FORMAT;
  readonly sources: readonly Source[];
  readonly facts: readonly CitedUnit[];
  readonly resources: readonly SupplyResource[];
  readonly products: readonly SupplyProduct[];
}

/** The codes of the findings of the catalog gate. */
export const SUPPLY_CODES = [
  "supplies-format",
  "supplies-twice",
  "supplies-kind",
  "supplies-resource",
  "supplies-fact",
  "supplies-basis",
  "supplies-amount",
  "supplies-unit",
  "supplies-shelf",
  "supplies-unused",
  "supplies-no-read",
  "supplies-no-reason",
  "supplies-energy",
  "supplies-cook-profile",
  "supplies-food-energy",
] as const;

/** A code of a finding of the catalog gate. */
export type SupplyCode = (typeof SUPPLY_CODES)[number];

/** A finding of the catalog gate, or of the gate of the facts and their sources. */
export type SupplyFinding = Finding<SupplyCode | FindingCode, "source" | "unit" | "resource" | "product">;

/**
 * The options of the catalog gate: the options of the gate of the sources, and the known FoodKeeper ids.
 */
export interface SupplyGateOptions extends GateOptions {
  /**
   * The ids of the products of the FoodKeeper data, for example the ids of `FOODKEEPER_PRODUCTS` of the entry
   * `/foodkeeper` of `@mark1russell7/stock`. With this option, a shelf life with an id that is not in the set is an
   * error. With no option, the gate does not examine the ids against the data.
   */
  readonly foodKeeper?: ReadonlySet<number> | readonly number[] | undefined;
}

/** This function gives an amount in a unit in any known form. `quantity` takes the canonical form only. */
function amountIn(value: number, unit: string): Quantity {
  return quantity(value, canonicalUnit(unit));
}

/** A product after the check of its fields: a shelf life that is not a record is not there. */
type CheckedProduct = Omit<SupplyProduct, "shelf"> & { readonly shelf: SupplyProduct["shelf"] | undefined };

/** This function gives a short text of a value from JSON that is not a record, for a message. */
function shown(value: unknown): string {
  if (value === undefined) return "not there";
  if (value === null) return "null";
  if (Array.isArray(value)) return "a list";
  if (typeof value === "object") return "a record";
  return `a value of the type ${typeof value}`;
}

/** This function tells if a value from JSON is a finite number. `quantity` throws for another value. */
function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** This function tells if a value from JSON is a finite number more than 0, the rule of each amount. */
function positive(value: unknown): value is number {
  return finite(value) && value > 0;
}

/** This function tells if two amounts are equal, to a relative error of 1e-9 for the rounding of a conversion. A value that is not finite, for example a conversion that overflows, is not equal to a value. */
function same(a: number, b: number): boolean {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
}

/** This function tells if a text is a unit of `@mark1russell7/quantity`. `convertible` throws for an unknown unit. */
function known(unit: unknown): boolean {
  if (typeof unit !== "string") return false;
  try {
    return convertible(unit, unit);
  } catch {
    return false;
  }
}

/** The unit that each food energy converts to. */
const ENERGY_UNIT = "kcal";
/** The unit that each shelf life converts to. */
const SHELF_UNIT = "d";
/** The unit that the energy of a fuel converts to. */
const FUEL_ENERGY_UNIT = "kJ";
/** The unit of a mass, for the mass of a fuel and of a dry food. */
const MASS_UNIT = "kg";
/** The unit of a volume, for the cook water and the bulk of a dry food. */
const VOLUME_UNIT = "L";
/** The unit of a count of pieces of a food, for the cook water for each piece and the piece mass. */
const PIECE_UNIT = "{each}";
/** The unit that a cook time converts to. */
const COOK_TIME_UNIT = "min";
/** The unit of the time of the fuel rate of a stove. */
const STOVE_TIME_UNIT = "h";
/** The unit of the run time of a device. */
const DEVICE_TIME_UNIT = "h";
/** The unit of the cook water of a dry food. */
const COOK_WATER_UNIT = "L/kg";
/** The unit of the energy of a fuel for each mass. */
const FUEL_ENERGY_RATE_UNIT = "kJ/kg";
/** The unit of the food energy of a food for each mass. */
const FOOD_ENERGY_RATE_UNIT = "kcal/kg";
/**
 * This function gives true for the unit of a size. That is a mass or a volume that converts to `kg` or `L`, or one
 * bare count, for example `{each}`. The kind of a unit is not sufficient. For example, `g/{each}` has the kind
 * mass, and it does not convert to `kg`.
 */
function sizeUnit(unit: string): boolean {
  return convertible(unit, "kg") || convertible(unit, "L") || countUnit(unit);
}

/** This function gives true for one bare count unit, for example `{each}`. */
function countUnit(unit: string): boolean {
  return /^{[^{}/]+}$/.test(unit) && kindOf(unit) === "count";
}

/** The four lists of a catalog, each with the record of its findings. */
const CATALOG_LISTS = [
  ["sources", "source"],
  ["facts", "unit"],
  ["resources", "resource"],
  ["products", "product"],
] as const;

/**
 * This function gives the sound part of a catalog from JSON, and an error for each bad shape.
 * The sound part has the four lists, and each item of a list is a record.
 * A catalog or an item that is not a record gives an error. A list that is not a list also gives an error.
 * The gate examines only the sound part, so it does not throw.
 */
function soundCatalog(input: unknown): { readonly catalog: SupplyCatalog; readonly faults: SupplyFinding[] } {
  const faults: SupplyFinding[] = [];
  const root = isRecord(input) ? input : undefined;
  if (root === undefined)
    faults.push({ level: "error", code: "supplies-format", record: "product", id: "", message: `The catalog is ${shown(input)}. It must be a record with the lists sources, facts, resources and products.` });
  const sound: Record<string, unknown> = { ...root };
  for (const [list, record] of CATALOG_LISTS) {
    const value = root?.[list];
    if (!Array.isArray(value)) {
      if (root !== undefined) faults.push({ level: "error", code: "supplies-format", record, id: list, message: `The list ${list} of the catalog is ${shown(value)}. It must be a list.` });
      sound[list] = [];
      continue;
    }
    sound[list] = value.filter((item: unknown, index: number) => {
      if (isRecord(item)) return true;
      faults.push({ level: "error", code: "supplies-format", record, id: `${list}[${String(index)}]`, message: `The item ${String(index)} of the list ${list} is ${shown(item)}. It must be a record.` });
      return false;
    });
  }
  return { catalog: sound as unknown as SupplyCatalog, faults };
}

/**
 * This function examines a catalog. It gives the findings of the sources and the facts (the gate of
 * `@mark1russell7/guidebook`), and the findings of the products:
 *
 * - An error (`supplies-format`) for a catalog or an item that is not a record, and for a list that is not a list.
 *   The gate examines the other items.
 * - An error for a product or a resource two times, a kind that is not a supply kind, and a gift of an unknown resource.
 * - An error for a product that gives no resource and has no basis. A no read of the basis (`noBasis`) gives a warning
 *   in place of the error. A product with a basis and a no read of the basis is an error.
 * - An error for a note that is not a fact of the catalog, and for a note two times. A note is a use of its fact.
 * - An error for a field `energy` on a product that is not food. The field is the food energy of one unit.
 * - An error for a fact that is not a fact of the catalog, and for an amount that is not more than 0. The basis of a
 *   product is also a fact.
 * - An error for an amount with no reason, with two reasons, or with a blank definition. A catalog from JSON can have them.
 * - An error for a field of a product that is null or not a record, for example `size: null` from JSON. The gate then
 *   examines the product with no such field, and does not throw.
 * - An error for a scaled amount that is not the rate times the amount of its reason, or that has a bad factor.
 * - An error for an amount that cites the size and is not equal to the size, and for a size that cites itself.
 * - An error for a food energy that is not equal to the sum of the food gifts of the product in a unit of energy. A
 *   food gift in another unit, for example a mass, makes the sum a lower limit. Then the error is for a sum that is more
 *   than the food energy. A gift with no read or a bad value makes the sum unknown, and the gate does not compare it.
 * - An error for a resource with a kind that is not a supply kind.
 * - An error for a unit that is not a unit of `@mark1russell7/quantity`.
 * - An error for a unit that does not convert to the unit of its resource.
 * - An error for a size in a unit that is not a mass, a volume or a count, for example `h` or `kcal`.
 * - An error for a count for each person in a unit that is not one bare count, for example `kg` or `{each}/{person}`.
 * - The amount of the item of an average price has the same checks as each other amount.
 * - With the option `foodKeeper`, an error for a FoodKeeper id of a shelf life that is not in the known ids.
 * - An error for a cited rate or time with no fact of the catalog, or with an amount that is not more than 0.
 * - An error for a cited rate or time with a unit that does not fit. The cook water is a volume for each volume or
 *   mass. The bulk is a mass for each volume. The cook time converts to `min`. The fuel energy of a resource is an
 *   energy for each mass, with a heating value. The food energy of a resource is a food energy for each mass.
 * - An error `supplies-food-energy` for a food energy on a resource that is not food in a unit of mass. And an error
 *   for a product of one food resource with a food energy, when the rate of the energy of the product is different.
 * - An error for cook facts on a product that is not food, and for a cook water for each volume with no bulk mass.
 *   The soak water and the quick soak water have the same checks as the cook water. A quick soak has a boil time.
 * - An error for a stove that burns a resource that is not in the catalog, or a resource that is not of the kind heat.
 * - An error for a fuel rate of a stove that is not an energy or a mass in a time. A rate in an energy with no
 *   heating value is also an error.
 * - An error for a device with no need code. An error for cells that are not a resource of the catalog of the kind
 *   power in a bare count. An error for a run time of a device that is not a time on a count of its cells.
 * - A warning for each value with no read, and for a no read with a blank reason.
 * - A warning for each fact and each source that no product uses.
 *
 * The function takes a decoded catalog: each record has the fields of its type. Decode a catalog from JSON first, for
 * example with the entry `/read` of `@mark1russell7/optional`. The gate then finds the values that the type does not hold.
 *
 * @param catalog - The catalog
 * @param options - The options of the gate of the sources, for example the date of the gate, and the known FoodKeeper ids
 */
export function checkSupplies(catalog: SupplyCatalog, options: SupplyGateOptions = {}): SupplyFinding[] {
  const shape = soundCatalog(catalog);
  catalog = shape.catalog;
  const { foodKeeper: knownFoodKeeper, ...gate } = options;
  const foodKeeper = knownFoodKeeper === undefined ? undefined : new Set<number>(knownFoodKeeper);
  const out: SupplyFinding[] = [...shape.faults, ...checkSources(catalog.sources, gate), ...checkUnits(catalog.facts, catalog.sources, gate)];
  const error = (code: SupplyCode, record: "resource" | "product", id: string, message: string): void => {
    out.push({ level: "error", code, record, id, message });
  };
  const warning = (code: SupplyCode, record: "source" | "unit" | "product", id: string, message: string): void => {
    out.push({ level: "warning", code, record, id, message });
  };
  if (catalog.format !== SUPPLY_FORMAT) error("supplies-format", "product", "", `The format is ${String(catalog.format)}. It must be ${SUPPLY_FORMAT}.`);

  const facts = new Map(catalog.facts.map((fact) => [fact.id, fact]));
  const used = new Set<string>();

  // Only the fuel rate, the boil yield and the adverse factor of a stove have a bound. A bound on another rate is an error, because its reader gives a bare value.
  const noBound = (record: "resource" | "product", id: string, what: string, value: unknown): void => {
    if (isRecord(value) && value["bound"] !== undefined)
      error("supplies-amount", record, id, `The ${what} of the ${record} ${id} has the bound ${shown(value["bound"])}. Only the fuel rate, the boil yield and the adverse factor of a stove have a bound.`);
  };
  /**
   * This function examines a cited rate: its fact, its two amounts and their units. The amount converts to one of the
   * units `to`, and the amount of the rate converts to one of the units `per`. It gives true for a good rate.
   */
  const rate = (record: "resource" | "product", id: string, what: string, value: unknown, to: readonly string[], per: readonly string[]): boolean => {
    if (!isRecord(value)) {
      error("supplies-amount", record, id, `The ${what} of the ${record} ${id} is ${shown(value)}. It must be a rate with its fact.`);
      return false;
    }
    const fact = value["fact"];
    const found = typeof fact === "string" ? facts.get(fact) : undefined;
    if (found === undefined || found.use !== "fact") error("supplies-fact", record, id, `The ${what} of the ${record} ${id} cites ${String(fact)}, and the catalog has no fact with that id.`);
    if (typeof fact === "string") used.add(fact);
    let good = found !== undefined && found.use === "fact";
    const parts: [string, unknown, unknown, readonly string[]][] = [[what, value["amount"], value["unit"], to]];
    const of = value["per"];
    if (isRecord(of)) parts.push([`amount of the ${what}`, of["amount"], of["unit"], per]);
    else {
      error("supplies-amount", record, id, `The ${what} of the ${record} ${id} has no amount that the rate is for (\`per\`).`);
      good = false;
    }
    for (const [name, amount, unit, targets] of parts) {
      if (!positive(amount)) {
        error("supplies-amount", record, id, `The ${name} of the ${record} ${id} is ${String(amount)}. It must be a finite number more than 0.`);
        good = false;
      }
      if (!known(unit)) {
        error("supplies-unit", record, id, `The unit ${String(unit)} of the ${name} of the ${record} ${id} is not a known unit.`);
        good = false;
      } else if (!targets.some((target) => convertible(unit as string, target))) {
        error("supplies-unit", record, id, `The ${name} of the ${record} ${id} is in ${String(unit)}. It must convert to ${targets.join(" or ")}.`);
        good = false;
      }
    }
    return good;
  };

  /** This function examines a cited time from low to high: its fact, its two values and its unit. */
  const span = (record: "resource" | "product", id: string, what: string, value: unknown, to: string, perMass = false): void => {
    if (!isRecord(value)) {
      error("supplies-amount", record, id, `The ${what} of the ${record} ${id} is ${shown(value)}. It must be a time from low to high with its fact.`);
      return;
    }
    const per = value["per"];
    if (per !== undefined) {
      if (!perMass) error("supplies-amount", record, id, `The ${what} of the ${record} ${id} has a mass (\`per\`). Only a cook time is for a mass of the dry food.`);
      else if (!isRecord(per) || !positive(per["amount"]))
        error("supplies-amount", record, id, `The mass of the ${what} of the ${record} ${id} is ${shown(per)}. It must be an amount more than 0 in a unit of mass.`);
      else if (!known(per["unit"]) || !convertible(per["unit"] as string, MASS_UNIT))
        error("supplies-unit", record, id, `The mass of the ${what} of the ${record} ${id} is in ${String(per["unit"])}. It must convert to ${MASS_UNIT}.`);
    }
    const fact = value["fact"];
    const found = typeof fact === "string" ? facts.get(fact) : undefined;
    if (found === undefined || found.use !== "fact") error("supplies-fact", record, id, `The ${what} of the ${record} ${id} cites ${String(fact)}, and the catalog has no fact with that id.`);
    if (typeof fact === "string") used.add(fact);
    const { low, high, unit } = value;
    for (const [name, amount] of [
      ["low", low],
      ["high", high],
    ] as const)
      if (!positive(amount)) error("supplies-amount", record, id, `The ${name} value of the ${what} of the ${record} ${id} is ${String(amount)}. It must be a finite number more than 0.`);
    if (positive(low) && positive(high) && low > high) error("supplies-amount", record, id, `The ${what} of the ${record} ${id} is from ${String(low)} to ${String(high)}. The low value must not be more than the high value.`);
    if (!known(unit)) error("supplies-unit", record, id, `The unit ${String(unit)} of the ${what} of the ${record} ${id} is not a known unit.`);
    else if (!convertible(unit as string, to)) error("supplies-unit", record, id, `The ${what} of the ${record} ${id} is in ${String(unit)}, and ${String(unit)} does not convert to ${to}.`);
  };
  /** This function examines the cook facts of a product or of a resource: each rate, each time and the bulk mass. */
  const cookCheck = (record: "resource" | "product", id: string, cook: CookFacts): void => {
    const { water, soak, quickSoak, bulk, piece, time, unsoakedTime, unsoakedWater } = cook;
    const per = [VOLUME_UNIT, MASS_UNIT, PIECE_UNIT];
    const goodWater = water !== undefined && rate(record, id, "cook water", water, [VOLUME_UNIT], per);
    const goodUnsoaked = unsoakedWater !== undefined && rate(record, id, "unsoaked cook water", unsoakedWater, [VOLUME_UNIT], per);
    const goodSoak = soak !== undefined && rate(record, id, "soak water", soak, [VOLUME_UNIT], per);
    const goodQuick = quickSoak !== undefined && rate(record, id, "quick soak water", quickSoak, [VOLUME_UNIT], per);
    if (bulk !== undefined) rate(record, id, "bulk mass", bulk, [MASS_UNIT], [VOLUME_UNIT]);
    if (piece !== undefined) rate(record, id, "piece mass", piece, [MASS_UNIT], [PIECE_UNIT]);
    noBound(record, id, "cook water", water);
    noBound(record, id, "unsoaked cook water", unsoakedWater);
    noBound(record, id, "soak water", soak);
    noBound(record, id, "quick soak water", quickSoak);
    noBound(record, id, "bulk mass", bulk);
    noBound(record, id, "piece mass", piece);
    if (time !== undefined) span(record, id, "cook time", time, COOK_TIME_UNIT, true);
    if (unsoakedTime !== undefined) span(record, id, "unsoaked cook time", unsoakedTime, COOK_TIME_UNIT, true);
    // A quick soak that is not a record has the error of `rate` above.
    if (isRecord(quickSoak)) {
      const boil: unknown = quickSoak["boil"];
      const stand: unknown = quickSoak["stand"];
      if (boil === undefined)
        error("supplies-amount", record, id, `The quick soak of the ${record} ${id} has no boil time. A quick soak has the time that its water stays at a boil.`);
      else span(record, id, "boil time of the quick soak", boil, COOK_TIME_UNIT);
      if (stand !== undefined) span(record, id, "stand time of the quick soak", stand, COOK_TIME_UNIT);
    }
    // A water rate for each volume of dry food needs the mass of that volume.
    if (goodWater && convertible(water.per.unit, VOLUME_UNIT) && bulk === undefined)
      error("supplies-fact", record, id, `The cook water of the ${record} ${id} is for a volume of dry food, and the ${record} has no bulk mass. The bulk mass converts the volume to a mass.`);
    if (goodUnsoaked && convertible(unsoakedWater.per.unit, VOLUME_UNIT) && bulk === undefined)
      error("supplies-fact", record, id, `The unsoaked cook water of the ${record} ${id} is for a volume of dry food, and the ${record} has no bulk mass. The bulk mass converts the volume to a mass.`);
    if (goodSoak && convertible(soak.per.unit, VOLUME_UNIT) && bulk === undefined)
      error("supplies-fact", record, id, `The soak water of the ${record} ${id} is for a volume of dry food, and the ${record} has no bulk mass. The bulk mass converts the volume to a mass.`);
    if (goodQuick && convertible(quickSoak.per.unit, VOLUME_UNIT) && bulk === undefined)
      error("supplies-fact", record, id, `The quick soak water of the ${record} ${id} is for a volume of dry food, and the ${record} has no bulk mass. The bulk mass converts the volume to a mass.`);
    // A water rate for each count of pieces needs the mass of one piece.
    const counted: readonly [string, CitedRate | undefined, boolean][] = [
      ["cook water", water, goodWater],
      ["unsoaked cook water", unsoakedWater, goodUnsoaked],
      ["soak water", soak, goodSoak],
      ["quick soak water", quickSoak, goodQuick],
    ];
    for (const [what, value, good] of counted)
      if (good && value !== undefined && convertible(value.per.unit, PIECE_UNIT) && piece === undefined)
        error("supplies-fact", record, id, `The ${what} of the ${record} ${id} is for a count of pieces, and the ${record} has no piece mass. The piece mass converts the count to a mass.`);
  };


  const resources = new Map<string, SupplyResource>();
  // The resources of the kind food in a unit of mass with a food energy. A product of one of them cites the same rate.
  const foodRates = new Map<string, CitedRate>();
  for (const resource of catalog.resources) {
    if (resources.has(resource.code)) error("supplies-twice", "resource", resource.code, `The resource ${resource.code} is two times in the catalog.`);
    if (!known(resource.unit)) error("supplies-unit", "resource", resource.code, `The unit ${String(resource.unit)} of the resource ${resource.code} is not a known unit.`);
    if (!(SUPPLY_KINDS as readonly string[]).includes(resource.kind)) error("supplies-kind", "resource", resource.code, `The kind ${String(resource.kind)} of the resource ${resource.code} is not a supply kind.`);
    if (resource.fuelEnergy !== undefined) {
      rate("resource", resource.code, "fuel energy", resource.fuelEnergy, [FUEL_ENERGY_UNIT], [MASS_UNIT]);
      noBound("resource", resource.code, "fuel energy", resource.fuelEnergy);
      const heating: unknown = isRecord(resource.fuelEnergy) ? resource.fuelEnergy.heating : undefined;
      if (isRecord(resource.fuelEnergy) && !(HEATING_VALUES as readonly unknown[]).includes(heating))
        error("supplies-amount", "resource", resource.code, `The fuel energy of the resource ${resource.code} has the heating value ${String(heating)}. It must be ${HEATING_VALUES.join(" or ")}.`);
    }
    if (resource.foodEnergy !== undefined) {
      rate("resource", resource.code, "food energy", resource.foodEnergy, [ENERGY_UNIT], [MASS_UNIT]);
      noBound("resource", resource.code, "food energy", resource.foodEnergy);
      // A unit that is not known has its own error, supplies-unit.
      if (resource.kind !== "food" || (known(resource.unit) && !convertible(resource.unit, MASS_UNIT)))
        error("supplies-food-energy", "resource", resource.code, `The resource ${resource.code} has a food energy. Only a resource of the kind food with a unit of mass has one.`);
      else if (isRecord(resource.foodEnergy)) foodRates.set(resource.code, resource.foodEnergy);
    }
    if (resource.cook !== undefined) {
      if (resource.kind !== "food" || (known(resource.unit) && !convertible(resource.unit, MASS_UNIT)))
        error("supplies-kind", "resource", resource.code, `The resource ${resource.code} has cook facts. Only a resource of the kind food with a unit of mass has them.`);
      if (isRecord(resource.cook)) cookCheck("resource", resource.code, resource.cook);
      else error("supplies-amount", "resource", resource.code, `The cook facts of the resource ${resource.code} are ${shown(resource.cook)}. They must be a record.`);
    }
    const raw: unknown = resource.raw;
    if (raw !== undefined) {
      if (resource.kind !== "food") error("supplies-kind", "resource", resource.code, `The resource ${resource.code} has a raw use. Only a resource of the kind food has one.`);
      if (!isRecord(raw) || (raw["read"] !== true && raw["read"] !== false))
        error("supplies-amount", "resource", resource.code, `The raw use of the resource ${resource.code} is ${shown(raw)}. It must be a read with its fact, or a no read.`);
      else if (raw["read"] === false) {
        const why = raw["why"];
        if (typeof why !== "string" || why.trim() === "") error("supplies-no-reason", "resource", resource.code, `The raw use of the resource ${resource.code} is a no read with no reason.`);
      } else {
        if (typeof raw["eaten"] !== "boolean") error("supplies-amount", "resource", resource.code, `The raw use of the resource ${resource.code} has eaten ${shown(raw["eaten"])}. It must be true or false.`);
        const fact = raw["fact"];
        const found = typeof fact === "string" ? facts.get(fact) : undefined;
        if (found === undefined || found.use !== "fact") error("supplies-fact", "resource", resource.code, `The raw use of the resource ${resource.code} cites ${String(fact)}, and the catalog has no fact with that id.`);
        if (typeof fact === "string") used.add(fact);
      }
    }
    resources.set(resource.code, resource);
  }

  /** This function examines the id of a fact that a reason cites. */
  const cite = (product: string, what: string, id: unknown): void => {
    const fact = typeof id === "string" ? facts.get(id) : undefined;
    if (fact === undefined || fact.use !== "fact") error("supplies-fact", "product", product, `${what} of the product ${product} cites ${String(id)}, and the catalog has no fact with that id.`);
    if (typeof id === "string") used.add(id);
  };
  /** This function examines the text of a definition. */
  const definition = (product: string, what: string, text: unknown): void => {
    if (typeof text !== "string" || text.trim() === "") error("supplies-fact", "product", product, `The definition of the ${what} of the product ${product} is blank.`);
  };
  /** This function examines an amount whose reason is the size of the product. The two amounts must be equal. */
  const sized = (record: CheckedProduct, what: string, value: { readonly amount: unknown; readonly unit: unknown; readonly size?: unknown }): void => {
    const product = record.id;
    if (value.size !== true) {
      error("supplies-fact", "product", product, `The field size of the ${what} of the product ${product} is ${String(value.size)}. A reason that cites the size has size: true.`);
      return;
    }
    const size = record.size;
    // A size cites itself with the reason size, or with a scaled reason whose amount cites the size. JSON can give
    // any value in each field of a scaled reason, so the read is safe.
    const sizeScaled = (size as { readonly scaled?: unknown } | undefined)?.scaled;
    const scaledOf: unknown = typeof sizeScaled === "object" && sizeScaled !== null ? (sizeScaled as { readonly of?: unknown }).of : undefined;
    const ofCitesSize = typeof scaledOf === "object" && scaledOf !== null && (scaledOf as { size?: unknown }).size !== undefined;
    if (size === undefined || size.read !== true || size.size !== undefined || ofCitesSize) {
      error("supplies-fact", "product", product, `The ${what} of the product ${product} cites the size, and the product has no read size with its own reason.`);
      return;
    }
    // The other checks give the error of a value that is not more than 0 or a unit that is not known, so this check
    // does not give a second error for them.
    if (!positive(value.amount) || !positive(size.amount) || !known(value.unit) || !known(size.unit)) return;
    const unit = value.unit as string;
    try {
      const why = whyNotConvertible(size.unit, unit);
      if (why !== undefined) {
        error("supplies-unit", "product", product, `The ${what} of the product ${product} is in ${unit}, and the size that it cites is in ${size.unit}: ${why}.`);
        return;
      }
      const expected = valueIn(amountIn(size.amount, size.unit), canonicalUnit(unit));
      if (!same(expected, value.amount)) error("supplies-amount", "product", product, `The ${what} of the product ${product} is ${String(value.amount)} ${unit}, and the size that it cites is ${String(expected)} ${unit}.`);
    } catch (cause) {
      const code = cause instanceof UnitError ? "supplies-unit" : "supplies-amount";
      error(code, "product", product, `The size that the ${what} of the product ${product} cites has no value in ${unit}: ${cause instanceof Error ? cause.message : String(cause)}.`);
    }
  };
  /** This function examines a scaled reason: its factors, and the amount against the rate times the amount of the reason. */
  const scaled = (record: CheckedProduct, what: string, reason: ScaledReason, value: number, unit: string): void => {
    const product = record.id;
    // A catalog from JSON can have a scaled reason with no rate, no amount of the rate or no amount.
    const { rate, of } = (typeof reason === "object" && reason !== null ? reason : {}) as Partial<ScaledReason>;
    if (typeof rate !== "object" || rate === null || typeof rate.per !== "object" || rate.per === null || typeof of !== "object" || of === null) {
      error("supplies-fact", "product", product, `The scaled ${what} of the product ${product} must have a rate with its amount (\`per\`), and the amount that the rate applies to (\`of\`).`);
      return;
    }
    cite(product, `The rate of the ${what}`, rate.fact);
    const ofReasons = (of.fact === undefined ? 0 : 1) + (of.definition === undefined ? 0 : 1) + (of.size === undefined ? 0 : 1);
    if (ofReasons !== 1) error("supplies-fact", "product", product, `The amount of the scaled ${what} of the product ${product} has ${String(ofReasons)} reasons. It must have one: a fact, a definition or the size.`);
    else if (of.fact !== undefined) cite(product, `The amount of the scaled ${what}`, of.fact);
    else if (of.size !== undefined) sized(record, `amount of the scaled ${what}`, of);
    else definition(product, `amount of the scaled ${what}`, of.definition);
    const factors: [string, number, unknown][] = [
      ["rate", rate.amount, rate.unit],
      ["amount of the rate", rate.per.amount, rate.per.unit],
      ["amount", of.amount, of.unit],
    ];
    let good = Number.isFinite(value) && value > 0 && known(unit);
    for (const [name, factor, factorUnit] of factors) {
      if (!known(factorUnit)) {
        error("supplies-unit", "product", product, `The unit ${String(factorUnit)} of the ${name} of the scaled ${what} of the product ${product} is not a known unit.`);
        good = false;
      }
      if (typeof factor !== "number" || !Number.isFinite(factor) || factor <= 0) {
        error("supplies-amount", "product", product, `The ${name} of the scaled ${what} of the product ${product} is ${String(factor)}. It must be a finite number more than 0.`);
        good = false;
      }
    }
    if (!good) return;
    // The units and the values are known, but quantity can still refuse the product: a level unit, for example dB,
    // or a value that overflows. Each refusal is a finding, and the gate does not throw.
    try {
      const total = multiply(divide(amountIn(rate.amount, rate.unit), amountIn(rate.per.amount, rate.per.unit)), amountIn(of.amount, of.unit));
      const why = whyNotConvertible(total.unit, unit);
      if (why !== undefined) {
        error("supplies-unit", "product", product, `The rate times the amount of the scaled ${what} of the product ${product} is in ${total.unit}, and it does not convert to ${unit}: ${why}.`);
        return;
      }
      const expected = valueIn(total, canonicalUnit(unit));
      if (!same(expected, value)) error("supplies-amount", "product", product, `The ${what} of the product ${product} is ${String(value)} ${unit}, and its rate times its amount gives ${String(expected)} ${unit}.`);
    } catch (cause) {
      const code = cause instanceof UnitError ? "supplies-unit" : "supplies-amount";
      error(code, "product", product, `The rate times the amount of the scaled ${what} of the product ${product} has no value: ${cause instanceof Error ? cause.message : String(cause)}.`);
    }
  };

  /** This function examines one cited amount, and gives the unit check to `units`. */
  const amount = (record: CheckedProduct, what: string, value: CitedAmount | NoRead, unit: string): void => {
    const product = record.id;
    // A catalog from JSON can give null in place of an amount, for example the amount of the item of an average price.
    const raw: unknown = value;
    if (!isRecord(raw)) {
      error("supplies-amount", "product", product, `The ${what} of the product ${product} is ${shown(value)}. It must be an amount with its reason, or a no read.`);
      return;
    }
    if (!value.read) {
      warning("supplies-no-read", "product", product, `The ${what} of the product ${product} is no read: ${String(value.why)}`);
      if (typeof value.why !== "string" || value.why.trim() === "") warning("supplies-no-reason", "product", product, `The no read of the ${what} of the product ${product} has no reason.`);
      return;
    }
    // The type permits one reason only. A catalog from JSON can have no reason, two reasons or a blank definition.
    const reasons = (value.fact === undefined ? 0 : 1) + (value.definition === undefined ? 0 : 1) + (value.scaled === undefined ? 0 : 1) + (value.size === undefined ? 0 : 1);
    if (reasons !== 1) error("supplies-fact", "product", product, `The ${what} of the product ${product} has ${String(reasons)} reasons. It must have one: a fact, a definition, a scaled reason or the size.`);
    else if (value.definition !== undefined) definition(product, what, value.definition);
    if (value.fact !== undefined) cite(product, `The ${what}`, value.fact);
    if (value.scaled !== undefined && reasons === 1) scaled(record, what, value.scaled, value.amount, value.unit);
    if (value.size !== undefined && reasons === 1) sized(record, what, value);
    if (!(Number.isFinite(value.amount) && value.amount > 0)) error("supplies-amount", "product", product, `The ${what} of the product ${product} is ${String(value.amount)}. It must be a finite number more than 0.`);
    if (!known(value.unit)) error("supplies-unit", "product", product, `The unit ${String(value.unit)} of the ${what} of the product ${product} is not a known unit.`);
    else if (known(unit) && !convertible(value.unit, unit)) error("supplies-unit", "product", product, `The ${what} of the product ${product} is in ${value.unit}, and ${value.unit} does not convert to ${unit}.`);
  };

  /**
   * This function examines the fields of a product that are records or lists. A catalog from JSON can give null or
   * another value in place of each. The function gives one finding for each such field, and gives the product with
   * no such field. `dropped` is true when it removed a gift, so the rule of a product with no gift does not apply.
   */
  const fieldsOf = (raw: SupplyProduct): { readonly product: CheckedProduct; readonly dropped: boolean } => {
    const id = raw.id;
    const fields: Record<string, unknown> = { ...raw };
    for (const field of ["size", "energy", "perPerson", "average", "cook", "stove", "opened", "device", "noBasis"] as const) {
      const value: unknown = raw[field];
      if (value === undefined || isRecord(value)) continue;
      const must = field === "noBasis" ? "a no read with its reason" : field === "cook" || field === "stove" || field === "opened" || field === "device" ? "a record of facts" : "an amount with its reason or a no read";
      error("supplies-amount", "product", id, `The field ${field} of the product ${id} is ${shown(value)}. It must be ${must}, or the product has no field ${field}.`);
      fields[field] = undefined;
    }
    const shelf: unknown = raw.shelf;
    if (!isRecord(shelf)) {
      error("supplies-shelf", "product", id, `The shelf life of the product ${id} is ${shown(shelf)}. It must be an amount with its reason, a FoodKeeper id or a no read.`);
      fields["shelf"] = undefined;
    }
    const notes: unknown = raw.notes;
    if (notes !== undefined && !Array.isArray(notes)) {
      error("supplies-fact", "product", id, `The field notes of the product ${id} is ${shown(notes)}. It must be a list of fact ids, or the product has no field notes.`);
      fields["notes"] = undefined;
    }
    const gives: unknown = raw.gives;
    let dropped = false;
    if (!Array.isArray(gives)) {
      error("supplies-resource", "product", id, `The field gives of the product ${id} is ${shown(gives)}. It must be a list of gifts.`);
      fields["gives"] = [];
      dropped = true;
    } else {
      fields["gives"] = gives.filter((gift: unknown) => {
        if (isRecord(gift) && isRecord(gift["amount"])) return true;
        const resource = isRecord(gift) && typeof gift["resource"] === "string" ? gift["resource"] : "an unknown resource";
        error("supplies-amount", "product", id, `A gift of ${resource} of the product ${id} is ${isRecord(gift) ? `a gift with the amount ${shown(gift["amount"])}` : shown(gift)}. Each gift has a resource and an amount with its reason or a no read.`);
        dropped = true;
        return false;
      });
    }
    return { product: fields as unknown as CheckedProduct, dropped };
  };

  const products = new Set<string>();
  for (const raw of catalog.products) {
    const { product, dropped } = fieldsOf(raw);
    if (products.has(product.id)) error("supplies-twice", "product", product.id, `The product ${product.id} is two times in the catalog.`);
    products.add(product.id);
    if (!(SUPPLY_KINDS as readonly string[]).includes(product.kind)) error("supplies-kind", "product", product.id, `The kind ${String(product.kind)} of the product ${product.id} is not a supply kind.`);
    const gifts = new Set<string>();
    for (const gift of product.gives) {
      if (gifts.has(gift.resource)) error("supplies-twice", "product", product.id, `The product ${product.id} gives the resource ${gift.resource} two times.`);
      gifts.add(gift.resource);
      const resource = resources.get(gift.resource);
      if (resource === undefined) error("supplies-resource", "product", product.id, `The product ${product.id} gives the resource ${gift.resource}, and the catalog has no such resource.`);
      else amount(product, `gift of ${gift.resource}`, gift.amount, resource.unit);
    }
    if (product.gives.length === 0 && !dropped && product.basis === undefined && product.noBasis === undefined)
      error("supplies-basis", "product", product.id, `The product ${product.id} gives no resource and has no basis. A product that gives no resource cites a fact in its basis, or gives a no read of the basis.`);
    if (product.basis !== undefined) {
      const fact = facts.get(product.basis);
      if (fact === undefined || fact.use !== "fact") error("supplies-fact", "product", product.id, `The basis of the product ${product.id} cites ${String(product.basis)}, and the catalog has no fact with that id.`);
      used.add(product.basis);
    }
    if (product.noBasis !== undefined) {
      const noBasis: unknown = product.noBasis;
      const why = isRecord(noBasis) ? noBasis["why"] : undefined;
      if (product.basis !== undefined) error("supplies-basis", "product", product.id, `The product ${product.id} has a basis and a no read of the basis. It must have one of the two.`);
      else if (!isRecord(noBasis) || noBasis["read"] !== false) error("supplies-basis", "product", product.id, `The no read of the basis of the product ${product.id} must have read: false and a reason.`);
      else {
        warning("supplies-no-read", "product", product.id, `The basis of the product ${product.id} is no read: ${String(why)}`);
        if (typeof why !== "string" || why.trim() === "") warning("supplies-no-reason", "product", product.id, `The no read of the basis of the product ${product.id} has no reason.`);
      }
    }
    const notes = new Set<unknown>();
    for (const note of product.notes ?? []) {
      if (notes.has(note)) error("supplies-twice", "product", product.id, `The product ${product.id} has the note ${String(note)} two times.`);
      notes.add(note);
      cite(product.id, "A note", note);
    }
    // An unknown kind has its own error above, so this rule examines only a known kind that is not food.
    if (product.energy !== undefined && product.kind !== "food" && (SUPPLY_KINDS as readonly string[]).includes(product.kind)) error("supplies-kind", "product", product.id, `The product ${product.id} has a food energy, and its kind is ${String(product.kind)}. Only a product of the kind food has a food energy.`);
    if (product.energy !== undefined) amount(product, "food energy", product.energy, ENERGY_UNIT);
    // `amount` gave the error of an amount that is not a finite number more than 0, so this check skips it.
    if (product.energy?.read === true && positive(product.energy.amount) && known(product.energy.unit) && convertible(product.energy.unit, ENERGY_UNIT)) {
      // The food gifts in a unit of energy share the food energy of the product. A gift of another kind, for example
      // the energy of a battery, is not food energy.
      const energy = valueIn(amountIn(product.energy.amount, product.energy.unit), ENERGY_UNIT);
      const food = product.gives.filter((gift) => resources.get(gift.resource)?.kind === "food");
      const inEnergy = food.filter((gift) => {
        const unit = resources.get(gift.resource)?.unit;
        return known(unit) && convertible(unit as string, ENERGY_UNIT);
      });
      // A food gift in another unit, for example the mass of dry rice, also has food energy. Then the sum is a lower limit.
      const lower = inEnergy.length < food.length;
      // A gift that the field check removed, a gift of a resource that is not in the catalog, a gift with no read, or a
      // value that the gift check refuses makes the sum unknown. The other checks give the finding.
      const unknownSum =
        dropped ||
        product.gives.some((gift) => !resources.has(gift.resource)) ||
        !inEnergy.every((gift) => gift.amount.read && positive(gift.amount.amount) && known(gift.amount.unit) && convertible(gift.amount.unit, ENERGY_UNIT));
      if (inEnergy.length > 0 && !unknownSum) {
        const sum = inEnergy.reduce((total, gift) => (gift.amount.read ? total + valueIn(amountIn(gift.amount.amount, gift.amount.unit), ENERGY_UNIT) : total), 0);
        const names = inEnergy.map((gift) => gift.resource).join(", ");
        const given = Number.isFinite(sum) ? `${String(sum)} kcal` : "more kcal than the largest finite number";
        if (lower && !same(sum, energy) && !(sum < energy))
          error("supplies-energy", "product", product.id, `The product ${product.id} gives ${given} of food energy in its gifts (${names}), and its food energy is ${String(energy)} kcal. Its other food gifts also have food energy, so the sum must not be more than the food energy.`);
        else if (!lower && !same(sum, energy))
          error("supplies-energy", "product", product.id, `The product ${product.id} gives ${given} of food energy in its gifts (${names}), and its food energy is ${String(energy)} kcal. The two must be equal.`);
      }
    }
    if (product.cook !== undefined) {
      // An unknown kind has its own error above, so this rule examines only a known kind that is not food.
      if (product.kind !== "food" && (SUPPLY_KINDS as readonly string[]).includes(product.kind)) error("supplies-kind", "product", product.id, `The product ${product.id} has cook facts, and its kind is ${String(product.kind)}. Only a product of the kind food has cook facts.`);
      cookCheck("product", product.id, product.cook);
    }
    if (product.stove !== undefined) {
      const { fuel, rate: fuelRate, boil, adverse, heating } = product.stove;
      const burned = typeof fuel === "string" ? resources.get(fuel) : undefined;
      if (burned === undefined) error("supplies-resource", "product", product.id, `The stove ${product.id} burns the resource ${String(fuel)}, and the catalog has no such resource.`);
      else if (burned.kind !== "heat") error("supplies-kind", "product", product.id, `The stove ${product.id} burns the resource ${burned.code}, and its kind is ${String(burned.kind)}. A fuel has the kind heat.`);
      const goodRate = fuelRate !== undefined && rate("product", product.id, "fuel rate of the stove", fuelRate, [FUEL_ENERGY_UNIT, MASS_UNIT], [STOVE_TIME_UNIT]);
      const bound: unknown = isRecord(fuelRate) ? fuelRate["bound"] : undefined;
      if (bound !== undefined && !(RATE_BOUNDS as readonly unknown[]).includes(bound))
        error("supplies-amount", "product", product.id, `The fuel rate of the stove ${product.id} has the bound ${shown(bound)}. It must be ${RATE_BOUNDS.join(" or ")}, or the rate has no bound.`);
      if (heating !== undefined && !(HEATING_VALUES as readonly unknown[]).includes(heating))
        error("supplies-amount", "product", product.id, `The fuel rate of the stove ${product.id} has the heating value ${String(heating)}. It must be ${HEATING_VALUES.join(" or ")}.`);
      if (boil !== undefined) {
        rate("product", product.id, "boil yield of the stove", boil, [VOLUME_UNIT], [MASS_UNIT]);
        const boilBound: unknown = isRecord(boil) ? boil["bound"] : undefined;
        if (boilBound !== undefined && !(RATE_BOUNDS as readonly unknown[]).includes(boilBound))
          error("supplies-amount", "product", product.id, `The boil yield of the stove ${product.id} has the bound ${shown(boilBound)}. It must be ${RATE_BOUNDS.join(" or ")}, or the yield has no bound.`);
        // The yield is for liquid water: it starts at 0 °C or more, and below the boil at 100 °C. A yield with no start is valid, and it gives no read.
        const start: unknown = isRecord(boil) ? boil["start"] : undefined;
        if (start !== undefined && !isRecord(start)) error("supplies-amount", "product", product.id, `The start temperature of the boil yield of the stove ${product.id} is ${shown(start)}. It must be a temperature with its fact.`);
        else if (isRecord(start)) {
          const celsius = start["celsius"];
          if (typeof celsius !== "number" || !Number.isFinite(celsius) || celsius < 0 || !(celsius < 100))
            error("supplies-amount", "product", product.id, `The start temperature of the boil yield of the stove ${product.id} is ${shown(celsius)}. It must be a number from 0 °C to less than 100 °C.`);
          cite(product.id, "The start temperature of the boil yield", start["fact"]);
        }
        // The end is the boil point at the test site: more than 0 °C, and 102 °C or less. The lowest dry land boils at approximately 101.4 °C.
        const end: unknown = isRecord(boil) ? boil["end"] : undefined;
        if (end !== undefined && !isRecord(end)) error("supplies-amount", "product", product.id, `The end temperature of the boil yield of the stove ${product.id} is ${shown(end)}. It must be a temperature with its fact.`);
        else if (isRecord(end)) {
          const celsius = end["celsius"];
          if (typeof celsius !== "number" || !Number.isFinite(celsius) || !(celsius > 0) || celsius > 102)
            error("supplies-amount", "product", product.id, `The end temperature of the boil yield of the stove ${product.id} is ${shown(celsius)}. It must be a number from more than 0 °C to 102 °C.`);
          const from = isRecord(start) ? start["celsius"] : undefined;
          if (typeof celsius === "number" && typeof from === "number" && !(from < celsius))
            error("supplies-amount", "product", product.id, `The boil yield of the stove ${product.id} starts at ${shown(from)} °C and ends at ${shown(celsius)} °C. The end must be more than the start.`);
          cite(product.id, "The end temperature of the boil yield", end["fact"]);
        }
      }
      if (adverse !== undefined) {
        const factor: unknown = adverse;
        const value = isRecord(factor) ? factor["factor"] : undefined;
        if (typeof value !== "number" || !Number.isFinite(value) || !(value >= 1))
          error("supplies-amount", "product", product.id, `The adverse factor of the stove ${product.id} is ${shown(value)}. It must be a finite number of 1 or more.`);
        const factorBound = isRecord(factor) ? factor["bound"] : undefined;
        if (factorBound !== undefined && !(RATE_BOUNDS as readonly unknown[]).includes(factorBound))
          error("supplies-amount", "product", product.id, `The adverse factor of the stove ${product.id} has the bound ${shown(factorBound)}. It must be ${RATE_BOUNDS.join(" or ")}, or the factor has no bound.`);
        const typical = isRecord(factor) ? factor["typical"] : undefined;
        if (typical !== undefined) {
          const low = isRecord(typical) ? typical["low"] : undefined;
          const high = isRecord(typical) ? typical["high"] : undefined;
          if (factorBound !== undefined)
            error("supplies-amount", "product", product.id, `The adverse factor of the stove ${product.id} has a bound and a typical range. A typical range is not a bound, so the factor must have only one of the two.`);
          if (typeof low !== "number" || typeof high !== "number" || !Number.isFinite(low) || !Number.isFinite(high) || !(low >= 1) || !(high >= low))
            error("supplies-amount", "product", product.id, `The typical range of the adverse factor of the stove ${product.id} is ${shown(typical)}. Its low and high must be finite numbers, with 1 <= low <= high.`);
          else if (typeof value === "number" && Number.isFinite(value) && value >= 1 && !(value >= low && value <= high))
            error("supplies-amount", "product", product.id, `The adverse factor of the stove ${product.id} is ${shown(value)}, outside its typical range ${low} to ${high}.`);
        }
        cite(product.id, "The adverse factor of the stove", isRecord(factor) ? factor["fact"] : undefined);
      }
      // A rate in an energy needs its heating value: the higher and the lower value of a fuel differ by 5% to 10%.
      if (goodRate && convertible(fuelRate.unit, FUEL_ENERGY_UNIT) && heating === undefined)
        error("supplies-amount", "product", product.id, `The fuel rate of the stove ${product.id} is an energy, and it has no heating value. Give ${HEATING_VALUES.join(" or ")}.`);
    }
    if (product.device !== undefined) {
      const { need, battery, run } = product.device;
      if (typeof need !== "string" || need.trim() === "") error("supplies-amount", "product", product.id, `The device ${product.id} gives the need ${shown(need)}. It must be the code of a need, for example alert.watch.`);
      const cell = typeof battery === "string" ? resources.get(battery) : undefined;
      if (cell === undefined) error("supplies-resource", "product", product.id, `The device ${product.id} runs on the resource ${String(battery)}, and the catalog has no such resource.`);
      else if (cell.kind !== "power") error("supplies-kind", "product", product.id, `The device ${product.id} runs on the resource ${cell.code}, and its kind is ${String(cell.kind)}. A cell has the kind power.`);
      else if (!countUnit(cell.unit)) error("supplies-unit", "product", product.id, `The device ${product.id} runs on the resource ${cell.code} in ${cell.unit}. The cells of a device are a bare count, for example {each}.`);
      const raw: unknown = run;
      if (isRecord(raw) && raw["read"] === false) {
        const why = raw["why"];
        warning("supplies-no-read", "product", product.id, `The run time of the device ${product.id} is no read: ${String(why)}`);
        if (typeof why !== "string" || why.trim() === "") warning("supplies-no-reason", "product", product.id, `The no read of the run time of the device ${product.id} has no reason.`);
      } else {
        noBound("product", product.id, "run time of the device", raw);
        rate("product", product.id, "run time of the device", raw, [DEVICE_TIME_UNIT], [cell !== undefined && countUnit(cell.unit) ? cell.unit : "{each}"]);
      }
    }
    if (product.opened !== undefined) {
      const { container, noCold } = product.opened;
      cite(product.id, "The use with no cold storage", noCold);
      amount(product, "container", container, "");
      const size = product.size;
      if (size === undefined) error("supplies-amount", "product", product.id, `The product ${product.id} has a container, and it has no size. The size gives the count of containers in a unit.`);
      // A bad amount has its own error from amount, so the count needs two positive amounts and adds no second error.
      else if (isRecord(container) && container.read && size.read && positive(container.amount) && positive(size.amount) && known(container.unit) && known(size.unit)) {
        if (!convertible(container.unit, size.unit)) error("supplies-unit", "product", product.id, `The container of the product ${product.id} is in ${container.unit}, and ${container.unit} does not convert to ${size.unit}, the unit of its size.`);
        else {
          const count = valueIn(amountIn(size.amount, size.unit), canonicalUnit(container.unit)) / valueIn(amountIn(container.amount, container.unit), canonicalUnit(container.unit));
          if (!same(count, Math.round(count)) || Math.round(count) < 1) error("supplies-amount", "product", product.id, `The size of the product ${product.id} holds ${String(count)} containers. It must hold a whole count of 1 or more.`);
        }
      }
    }
    if (product.size !== undefined) {
      // The size has no single unit to convert to. Its unit must be a mass, a volume or one bare count. An unknown unit
      // has its own error.
      amount(product, "size", product.size, "");
      if (product.size.read && known(product.size.unit) && !sizeUnit(product.size.unit))
        error("supplies-unit", "product", product.id, `The size of the product ${product.id} is in ${product.size.unit}. It must be a mass, a volume or a count.`);
    }
    if (product.perPerson !== undefined) {
      // The count has no single unit to convert to. Its unit must be one bare count. An unknown unit has its own error.
      // A count that is not read gives no count of units, so the gate refuses it. A catalog from JSON can have one.
      if (product.perPerson.read !== true) error("supplies-amount", "product", product.id, `The count for each person of the product ${product.id} is not read. A product with no known count has no field perPerson.`);
      else amount(product, "count for each person", product.perPerson, "");
      if (product.perPerson.read === true && known(product.perPerson.unit) && !countUnit(product.perPerson.unit))
        error("supplies-unit", "product", product.id, `The count for each person of the product ${product.id} is in ${product.perPerson.unit}. It must be one bare count, for example {each}.`);
    }
    if (product.forPersons !== undefined) {
      // The count of persons divides the count for each person, so it has no meaning without it.
      if (product.perPerson === undefined) error("supplies-amount", "product", product.id, `The product ${product.id} has a count of persons (forPersons) and no count perPerson. The count of persons is for the count perPerson.`);
      if (!(Number.isSafeInteger(product.forPersons) && product.forPersons >= 1))
        error("supplies-amount", "product", product.id, `The count of persons (forPersons) of the product ${product.id} is ${shown(product.forPersons)}. It must be a whole number of 1 or more.`);
    }
    if (product.average !== undefined) amount(product, "average price", product.average.read ? product.average.per : product.average, product.average.read && isRecord(product.average.per) ? product.average.per.unit : "");
    if (product.shelf === undefined) continue;
    if ("foodKeeper" in product.shelf) {
      if (!(Number.isSafeInteger(product.shelf.foodKeeper) && product.shelf.foodKeeper > 0)) error("supplies-shelf", "product", product.id, `The FoodKeeper id of the product ${product.id} is ${String(product.shelf.foodKeeper)}. It must be a whole number more than 0.`);
      else if (foodKeeper !== undefined && !foodKeeper.has(product.shelf.foodKeeper))
        error("supplies-shelf", "product", product.id, `The FoodKeeper id ${String(product.shelf.foodKeeper)} of the product ${product.id} is not in the known FoodKeeper ids.`);
    } else amount(product, "shelf life", product.shelf, SHELF_UNIT);
  }

  // A store of a resource does not tell its products apart. So the products of one dry food must give one cook converter.
  const profiles = new Map<string, { readonly id: string; readonly profile: CookProfile }>();
  for (const product of catalog.products) {
    if (!Array.isArray(product.gives)) continue;
    // A gift of a bad shape has an error of its own above. It is not a food here.
    const resourceOf = (gift: unknown): SupplyResource | undefined => (isRecord(gift) && typeof gift["resource"] === "string" ? resources.get(gift["resource"]) : undefined);
    const foods = product.gives.filter((gift) => resourceOf(gift)?.kind === "food").length;
    for (const gift of product.gives) {
      const resource = resourceOf(gift);
      if (resource === undefined || !dryFood(resource)) continue;
      const profile = cookProfile(product, gift, resource.unit, foods);
      const first = profiles.get(resource.code);
      if (first === undefined) {
        profiles.set(resource.code, { id: product.id, profile });
        continue;
      }
      const differ = profileDifference(first.profile, profile);
      if (differ.length > 0)
        error("supplies-cook-profile", "product", product.id, `The product ${product.id} gives the dry food ${resource.code}, as ${first.id} does, with a different ${differ.join(", ")}. Give each cook profile its own resource.`);
    }
  }

  // A product of one food resource with a food energy cites the same rate as the resource: the catalog has one food energy for each food.
  for (const product of catalog.products) {
    if (!Array.isArray(product.gives)) continue;
    const foods = product.gives.map((gift: unknown) => (isRecord(gift) && typeof gift["resource"] === "string" ? resources.get(gift["resource"]) : undefined)).filter((resource) => resource?.kind === "food");
    const food = foods.length === 1 ? foods[0] : undefined;
    const cited = food === undefined ? undefined : foodRates.get(food.code);
    const energy: unknown = product.energy;
    if (food === undefined || cited === undefined || !isRecord(energy) || !isRecord(energy["scaled"])) continue;
    const scaled: unknown = energy["scaled"]["rate"];
    // A rate with a bad fact, amount or unit has its own error. The gate compares only a sound rate.
    if (!isRecord(scaled) || typeof scaled["fact"] !== "string" || facts.get(scaled["fact"])?.use !== "fact") continue;
    const same = sameRate(scaled, cited);
    if (same === undefined) continue;
    if (scaled["fact"] !== cited.fact || !same)
      error("supplies-food-energy", "product", product.id, `The energy of the product ${product.id} has a rate that is not the food energy of its resource ${food.code} (${cited.fact}).`);
  }

  for (const fact of catalog.facts) if (!used.has(fact.id)) warning("supplies-unused", "unit", fact.id, `No product uses the fact ${fact.id}.`);
  const cited = new Set(catalog.facts.map((fact) => fact.source));
  for (const source of catalog.sources) if (!cited.has(source.id)) warning("supplies-unused", "source", source.id, `No fact cites the source ${source.id}.`);
  return out;
}

/**
 * This function gives the wants of the products with a part, in the order of the catalog, for `buyCandidates`.
 * A product with no part has no offer, so it is not in the result.
 *
 * @param catalog - The catalog
 * @param max - The largest count of units of a product. The default is 1 for each product
 */
export function supplyWants(catalog: SupplyCatalog, max: (product: SupplyProduct) => number = () => 1): ProductWant[] {
  return catalog.products.flatMap((product) => (product.want === undefined ? [] : [{ product: product.id, want: product.want, max: max(product) }]));
}

/**
 * This function gives the largest count of units of each product for a household, for `supplyWants`. A product with a
 * count for each person has that count times the persons, divided by its count of persons (`forPersons`). The result
 * goes up to the next whole unit. Each other product has 1. The calculation is exact: the count is the decimal of its number, so 1.1
 * for each person of 50 persons gives 55, not 56. 1 for each 3 persons of 7 persons gives 3.
 *
 * @param people - The count of persons of the household. The persons are input data of the user.
 * @returns The function `max` of `supplyWants`
 * @throws RangeError when the count of persons is not a whole number of 0 or more
 */
export function kitMax(people: number): (product: SupplyProduct) => number {
  if (!(Number.isSafeInteger(people) && people >= 0)) throw new RangeError(`The count of persons is ${String(people)}. It must be a whole number of 0 or more.`);
  const persons = rationals.fromNumber(people);
  return (product) =>
    product.perPerson === undefined
      ? 1
      : rationals.toNumber(rationals.ceil(rationals.div(rationals.mul(rationals.fromNumber(product.perPerson.amount), persons), rationals.fromNumber(product.forPersons ?? 1))));
}

/** The gift of a count of units: an amount in the unit of its resource, or no read. */
export type GiftOf = { readonly resource: string; readonly read: true; readonly amount: number; readonly unit: string } | { readonly resource: string; readonly read: false; readonly why: string };

/**
 * This function gives the resources of a count of units of a product, each in the unit of its resource.
 * A gift with no read stays no read: it is not 0.
 *
 * @param catalog - The catalog
 * @param id - The `id` of the product
 * @param units - The count of units
 * @throws RangeError when the count of units is not a finite number of 0 or more
 * @throws RangeError when the catalog has no such product, or a gift of an unknown resource
 * @throws The error of `valueIn` of `@mark1russell7/quantity` when the unit of a gift does not convert to the unit of its resource
 */
export function giftsOf(catalog: SupplyCatalog, id: string, units: number): GiftOf[] {
  if (!(Number.isFinite(units) && units >= 0)) throw new RangeError(`The count of units is ${String(units)}. It must be a finite number of 0 or more.`);
  const product = catalog.products.find((each) => each.id === id);
  if (product === undefined) throw new RangeError(`The catalog has no product ${id}.`);
  return product.gives.map((gift): GiftOf => {
    const resource = catalog.resources.find((each) => each.code === gift.resource);
    if (resource === undefined) throw new RangeError(`The product ${id} gives the resource ${gift.resource}, and the catalog has no such resource.`);
    if (!gift.amount.read) return { resource: gift.resource, read: false, why: gift.amount.why };
    return { resource: gift.resource, read: true, amount: units * valueIn(quantity(gift.amount.amount, gift.amount.unit), resource.unit), unit: resource.unit };
  });
}

/**
 * This function gives the mass of the dry food that a cook time is for, in `kg`, since 0.12.4. A time with no field `per`
 * is the time of one pot, and gives `undefined`. A time with `per` grows with the mass. The time of a batch is the time
 * times the mass of the batch, divided by this mass.
 *
 * @param time - The cook time
 * @returns The mass in `kg`, or `undefined` for the time of one pot
 * @throws The error of `@mark1russell7/quantity` when the unit is not known or does not convert to `kg`
 */
export function cookTimeMass(time: CitedSpan): Quantity | undefined {
  if (time.per === undefined) return undefined;
  return quantity(valueIn(amountIn(time.per.amount, time.per.unit), MASS_UNIT), MASS_UNIT);
}

/**
 * This function gives the cook water of a food in `L/kg`, from its cited facts. A water rate for each mass converts
 * directly. A water rate for each volume divides by the bulk mass of the food. A rate for each count of pieces divides by
 * the piece mass (since 0.12.5). A product with no water rate, or with no bulk mass or piece mass for its rate, gives `undefined`. It is not 0.
 * A resource of the catalog with cook facts also takes this function, since 0.12.5. An example is a fresh food of a harvest.
 *
 * @param product - The product, or a resource with cook facts
 * @returns The litres of water for each kilogram of the dry food, or `undefined`
 * @throws The error of `@mark1russell7/quantity` when a unit is not known or does not convert
 */
export function cookWater(product: Pick<SupplyProduct, "cook">): Quantity | undefined {
  return waterPerMass(product, product.cook?.water);
}

/**
 * This function gives the cook water of a dry food with no soak in `L/kg`, from its cited facts. `cookWater` gives the cook
 * water after a soak in the same way. It does not derive the value from the soak water or from the cook water after a soak. A product with
 * no unsoaked cook water, or with a rate for each volume and no bulk mass, gives `undefined`. It is not 0.
 *
 * @param product - The product
 * @returns The litres of water for each kilogram of the dry food, or `undefined`
 * @throws The error of `@mark1russell7/quantity` when a unit is not known or does not convert
 */
export function unsoakedCookWater(product: Pick<SupplyProduct, "cook">): Quantity | undefined {
  return waterPerMass(product, product.cook?.unsoakedWater);
}

/**
 * This function gives the soak water of a dry food in `L/kg`, from its cited facts, as `cookWater` gives the cook water. The cook
 * discards the soak water. A product with no soak rate, or with a soak rate for each volume and no bulk mass, gives `undefined`.
 *
 * @param product - The product
 * @returns The litres of soak water for each kilogram of the dry food, or `undefined`
 * @throws The error of `@mark1russell7/quantity` when a unit is not known or does not convert
 */
export function soakWater(product: Pick<SupplyProduct, "cook">): Quantity | undefined {
  return waterPerMass(product, product.cook?.soak);
}

/**
 * This function gives the water of the quick soak of a dry food in `L/kg`, from its cited facts. `soakWater` gives the
 * water of the cold soak in the same way. The cook discards this water. The water boils, so it also needs heat. A product with no quick
 * soak, or with a quick soak rate for each volume and no bulk mass, gives `undefined`.
 *
 * @param product - The product
 * @returns The litres of quick soak water for each kilogram of the dry food, or `undefined`
 * @throws The error of `@mark1russell7/quantity` when a unit is not known or does not convert
 */
export function quickSoakWater(product: Pick<SupplyProduct, "cook">): Quantity | undefined {
  return waterPerMass(product, product.cook?.quickSoak);
}

/** The values of the cook converter of a dry food for each unit of its resource, by name. A value with no read is `undefined`. */
type CookProfile = readonly (readonly [string, number | undefined])[];

/** This function tells if a resource is a dry food to cook: a food in a unit of mass. */
function dryFood(resource: SupplyResource): boolean {
  return resource.kind === "food" && known(resource.unit) && convertible(resource.unit, MASS_UNIT);
}

/**
 * This function gives the cook profile of the gift of a product. It has the waters in `L/kg` and the times in minutes.
 * It also has the food energy for each unit of the resource. These values decide the water, the fuel and the energy of a cook converter.
 * A value that does not convert is `undefined`, because the gate gives its own error for it.
 */
function cookProfile(product: SupplyProduct, gift: SupplyGift, unit: string, foods: number): CookProfile {
  const tried = (value: () => number | undefined): number | undefined => {
    try {
      const got = value();
      return got === undefined || !Number.isFinite(got) ? undefined : got;
    } catch {
      return undefined;
    }
  };
  const water = (name: string, rate: (product: SupplyProduct) => Quantity | undefined): readonly [string, number | undefined] => [
    name,
    tried(() => {
      const got = rate(product);
      return got === undefined ? undefined : valueIn(got, COOK_WATER_UNIT);
    }),
  ];
  // A time for a mass of the food is in min for each kg. The basis tells it apart from a pot time of the same value.
  const span = (name: string, value: CitedSpan | undefined): (readonly [string, number | undefined])[] => {
    const mass = (): number => (value?.per === undefined ? 1 : valueIn(cookTimeMass(value)!, MASS_UNIT));
    return [
      [`${name} (low)`, tried(() => (value === undefined ? undefined : valueIn(amountIn(value.low, value.unit), COOK_TIME_UNIT) / mass()))],
      [`${name} (high)`, tried(() => (value === undefined ? undefined : valueIn(amountIn(value.high, value.unit), COOK_TIME_UNIT) / mass()))],
      [`${name} (for each kg)`, value?.per === undefined ? undefined : 1],
    ];
  };
  const cook = product.cook;
  const energy = tried(() => {
    const food = product.energy;
    const amount = gift.amount;
    // The catalog gives one energy for the whole product, so a product of more than one food has no energy for each food.
    if (foods !== 1 || food === undefined || !food.read || !isRecord(amount) || !amount.read) return undefined;
    return valueIn(amountIn(food.amount, food.unit), ENERGY_UNIT) / valueIn(amountIn(amount.amount, amount.unit), canonicalUnit(unit));
  });
  return [
    water("cook water", cookWater),
    water("cook water with no soak", unsoakedCookWater),
    water("soak water", soakWater),
    water("quick soak water", quickSoakWater),
    ...span("cook time", cook?.time),
    ...span("cook time with no soak", cook?.unsoakedTime),
    ...span("boil time of the quick soak", cook?.quickSoak?.boil),
    ...span("stand time of the quick soak", cook?.quickSoak?.stand),
    ["food energy", energy],
  ];
}

/** This function gives the names of the values that differ between two cook profiles. A value with a read and a value with no read differ. */
function profileDifference(a: CookProfile, b: CookProfile): string[] {
  return a
    .filter(([, value], index) => {
      const other = b[index]?.[1];
      return value === undefined || other === undefined ? value !== other : !same(value, other);
    })
    .map(([name]) => name);
}

/** This function gives a water rate of a dry food in `L/kg`. A rate for each volume divides by the bulk mass of the food. */
function waterPerMass(product: Pick<SupplyProduct, "cook">, water: CitedRate | undefined): Quantity | undefined {
  if (water === undefined) return undefined;
  const ratio = divide(amountIn(water.amount, water.unit), amountIn(water.per.amount, water.per.unit));
  if (convertible(water.per.unit, MASS_UNIT)) return quantity(valueIn(ratio, COOK_WATER_UNIT), COOK_WATER_UNIT);
  if (convertible(water.per.unit, PIECE_UNIT)) {
    const piece = product.cook?.piece;
    if (piece === undefined) return undefined;
    const mass = divide(amountIn(piece.amount, piece.unit), amountIn(piece.per.amount, piece.per.unit));
    return quantity(valueIn(divide(ratio, mass), COOK_WATER_UNIT), COOK_WATER_UNIT);
  }
  const bulk = product.cook?.bulk;
  if (bulk === undefined) return undefined;
  const density = divide(amountIn(bulk.amount, bulk.unit), amountIn(bulk.per.amount, bulk.per.unit));
  return quantity(valueIn(divide(ratio, density), COOK_WATER_UNIT), COOK_WATER_UNIT);
}

/**
 * This function gives the energy of a fuel in `kJ/kg`, from its cited rate. For example, 2219.2 kJ in 44.0956 g gives
 * 50327 kJ/kg. A resource with no field `fuelEnergy` gives `undefined`. The field `heating` of the rate tells which
 * value it is.
 *
 * @param resource - The resource of the fuel
 * @returns The energy for each kilogram of the fuel, or `undefined`
 * @throws The error of `@mark1russell7/quantity` when a unit is not known or does not convert
 */
export function fuelEnergyPerMass(resource: SupplyResource): Quantity | undefined {
  const energy = resource.fuelEnergy;
  if (energy === undefined) return undefined;
  const value = divide(amountIn(energy.amount, energy.unit), amountIn(energy.per.amount, energy.per.unit));
  return quantity(valueIn(value, FUEL_ENERGY_RATE_UNIT), FUEL_ENERGY_RATE_UNIT);
}

/**
 * This function gives the food energy of a food in `kcal/kg`, from its cited rate. For example, 347 kcal in 100 g gives
 * 3470 kcal/kg. A resource with no field `foodEnergy` gives `undefined`. Since 0.11.10.
 *
 * @param resource - The resource of the food
 * @returns The food energy for each kilogram of the food, or `undefined`
 * @throws The error of `@mark1russell7/quantity` when a unit is not known or does not convert
 */
export function foodEnergyPerMass(resource: SupplyResource): Quantity | undefined {
  const energy = resource.foodEnergy;
  if (energy === undefined) return undefined;
  const value = divide(amountIn(energy.amount, energy.unit), amountIn(energy.per.amount, energy.per.unit));
  return quantity(valueIn(value, FOOD_ENERGY_RATE_UNIT), FOOD_ENERGY_RATE_UNIT);
}

/**
 * This function tells if people eat a food raw, from the raw use of its resource. A layer counts the food energy
 * of a harvest as a direct use only for a food that people eat raw. Since 0.12.2.
 *
 * @param resource - The resource of the food
 * @returns `true` or `false` from the cited raw use, or `undefined` for a no read or a resource with no raw use
 */
export function eatenRaw(resource: SupplyResource): boolean | undefined {
  const raw = resource.raw;
  return raw !== undefined && raw.read ? raw.eaten : undefined;
}

/** This function tells if a rate of a record gives the same value as a cited rate. It gives undefined for a rate with a bad amount or unit. */
function sameRate(value: Record<string, unknown>, cited: CitedRate): boolean | undefined {
  const per = value["per"];
  if (!isRecord(per) || !positive(value["amount"]) || !positive(per["amount"]) || !known(value["unit"]) || !known(per["unit"])) return undefined;
  try {
    const a = divide(amountIn(value["amount"] as number, value["unit"] as string), amountIn(per["amount"] as number, per["unit"] as string));
    const b = divide(amountIn(cited.amount, cited.unit), amountIn(cited.per.amount, cited.per.unit));
    return Math.abs(valueIn(a, FOOD_ENERGY_RATE_UNIT) - valueIn(b, FOOD_ENERGY_RATE_UNIT)) <= 1e-9 * Math.abs(valueIn(b, FOOD_ENERGY_RATE_UNIT));
  } catch {
    return undefined;
  }
}

/** The price of one unit of a product from an average price, or no read with the reason. */
export type SupplyPrice =
  | { readonly product: string; readonly read: true; readonly price: Quantity; readonly average: string; readonly period: string }
  | { readonly product: string; readonly read: false; readonly why: string };

/**
 * This function gives the price of one unit of each product with a join to a series, in the order of the catalog.
 * It takes the last month of each series (`latestAverages`). The price is in the money of the average price.
 *
 * - A product with no join is not in the result.
 * - A join with no read, a series with no price, and a unit that does not fit give no read. A no read is not 0.
 * - The unit of the series must convert to the unit of the product, for example USD/lb to 1 kg.
 * - With the option `since`, a last price before that month gives no read. A series that stops then gives no old price.
 *
 * @param catalog - The catalog
 * @param prices - The average prices, from one or more reads
 * @param options - The option `since`: the first month of a price that the result can use, in the form `YYYY-MM`
 * @returns The price of one unit of each product with a join, or no read with the reason
 * @throws RangeError when `since` is not a month in the form `YYYY-MM`
 */
export function averageSupplyPrices(catalog: SupplyCatalog, prices: readonly AveragePrice[], options: { readonly since?: string | undefined } = {}): SupplyPrice[] {
  const { since } = options;
  if (since !== undefined && !monthSchema.safeParse(since).success) throw new RangeError(`The month ${String(since)} is not in the form YYYY-MM.`);
  const last = new Map(latestAverages(prices).map((price) => [`${price.source}:${price.series}`, price]));
  return catalog.products.flatMap((product): SupplyPrice[] => {
    const join = product.average;
    if (join === undefined) return [];
    const none = (why: string): SupplyPrice[] => [{ product: product.id, read: false, why }];
    if (!join.read) return none(join.why);
    const average = last.get(`${join.source}:${join.series}`);
    if (average === undefined) return none(`The prices have no average price of the series ${join.series} of ${join.source}.`);
    if (since !== undefined && average.period < since) return none(`The last average price of the series ${join.series} of ${join.source} is for ${average.period}, before ${since}.`);
    const money = moneyOf(average.price.unit);
    if (money === undefined) return none(`The unit ${average.price.unit} of ${average.id} is not a price for each unit of an amount.`);
    if (!known(join.per.unit)) return none(`The unit ${String(join.per.unit)} of the product ${product.id} is not a known unit.`);
    const unit = `${money}/${join.per.unit}`;
    const why = whyNotConvertible(average.price.unit, unit);
    if (why !== undefined) return none(`The average price ${average.id} is in ${average.price.unit}, and it does not convert to ${unit}: ${why}.`);
    const price = quantity(valueIn(average.price, unit) * join.per.amount, money);
    return [{ product: product.id, read: true, price, average: average.id, period: average.period }];
  });
}

/** A candidate of a buy order of supplies, with the basis of its price. */
export interface SupplyCandidate extends BuyCandidate {
  /**
   * The basis of the price. `offer`: the price of a live offer, and `quote` is the id of the offer. `average`: the
   * average price of a series, and `quote` is the id of the average price. An average price is an estimate of the cost,
   * not an offer of a seller.
   */
  readonly basis: "offer" | "average";
}

/** The candidates of a buy order of supplies, and the products that have no price. */
export interface SupplyCandidates {
  readonly currency: string;
  readonly candidates: readonly SupplyCandidate[];
  readonly unpriced: readonly { readonly product: string; readonly why: string }[];
}

/** The options of `supplyCandidates`. */
export interface SupplyCandidateOptions extends CandidateOptions {
  /** The largest count of units of a product, for example from `kitMax`. A candidate with a max of 0 buys no unit. */
  readonly max: (product: SupplyProduct) => number;
  /** The average prices, from one or more reads, for the products with a join to a series. The default is none. */
  readonly averages?: readonly AveragePrice[] | undefined;
  /** The first month of an average price that the result can use, in the form `YYYY-MM`, as in `averageSupplyPrices`. */
  readonly since?: string | undefined;
}

/**
 * This function gives a candidate of a buy order for each product of the catalog with a price, in the order of the
 * catalog. It joins `buyCandidates` and `averageSupplyPrices`. Each product of the catalog is a candidate or unpriced.
 *
 * - A usable live offer gives the price, with the basis `offer`.
 * - With no usable offer, the average price of the join of the product gives the price, with the basis `average`.
 *   The average price must be in the currency of the order.
 * - Each other product is in `unpriced`, with the reason of each basis. A product with no price has no cost of 0.
 *
 * @param catalog - The catalog
 * @param observations - The observations of the live offers
 * @param options - The currency, the conditions, the largest count of units and the average prices
 * @throws RangeError when a max is not a whole number of 0 or more, or when `since` is not a month in the form `YYYY-MM`
 */
export function supplyCandidates(catalog: SupplyCatalog, observations: readonly Observation[], options: SupplyCandidateOptions): SupplyCandidates {
  const { currency, conditions, max } = options;
  const counts = new Map(catalog.products.map((product) => [product.id, max(product)]));
  for (const [product, count] of counts) {
    if (!(Number.isSafeInteger(count) && count >= 0)) throw new RangeError(`The max of the product ${product} is ${String(count)}. It must be a whole number of 0 or more.`);
  }
  const offers = buyCandidates(supplyWants(catalog, max), observations, { currency, conditions });
  const byOffer = new Map(offers.candidates.map((candidate) => [candidate.product, candidate]));
  const offerWhy = new Map(offers.unpriced.map((item) => [item.product, item.why]));
  const averages = new Map(averageSupplyPrices(catalog, options.averages ?? [], { since: options.since }).map((price) => [price.product, price]));
  const candidates: SupplyCandidate[] = [];
  const unpriced: { product: string; why: string }[] = [];
  for (const product of catalog.products) {
    const offer = byOffer.get(product.id);
    if (offer !== undefined) {
      candidates.push({ ...offer, basis: "offer" });
      continue;
    }
    const average = averages.get(product.id);
    if (average?.read === true && convertible(average.price.unit, currency)) {
      candidates.push({ product: product.id, price: valueIn(average.price, currency), max: counts.get(product.id)!, quote: average.average, basis: "average" });
      continue;
    }
    const why = [
      product.want === undefined ? "The catalog gives no part for the offers of this product." : (offerWhy.get(product.id) ?? "No live offer matches the part."),
      average === undefined
        ? "The catalog gives no series of average prices for this product."
        : average.read
          ? `The average price ${average.average} is in ${average.price.unit}, not in ${currency}.`
          : average.why,
    ];
    unpriced.push({ product: product.id, why: why.join(" ") });
  }
  return { currency, candidates, unpriced };
}
