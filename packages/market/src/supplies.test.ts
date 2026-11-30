import { convertible, quantity, valueIn } from "@mark1russell7/quantity";
import { FOODKEEPER_PRODUCTS } from "@mark1russell7/stock/foodkeeper";
import { describe, expect, it } from "vitest";
import { buyCandidates } from "./order.ts";
import type { AveragePrice } from "./average.ts";
import type { Observation } from "./offers.ts";
import { averageSupplyPrices, checkSupplies, supplyCandidates, giftsOf, kitMax, SUPPLY_KINDS, supplyWants, type SupplyCatalog, type SupplyProduct } from "./supplies.ts";
import { SUPPLY_CATALOG } from "./supplies-data.ts";

/** The date of the newest check of a source of the catalog. The gate at that date finds no source that is checked in the future. */
const NEWEST_CHECK = SUPPLY_CATALOG.sources.map((source) => source.checked).reduce((a, b) => (a > b ? a : b));

const codes = (catalog: SupplyCatalog): string[] => checkSupplies(catalog).map((finding) => finding.code);
const errors = (catalog: SupplyCatalog): string[] =>
  checkSupplies(catalog)
    .filter((finding) => finding.level === "error")
    .map((finding) => finding.code);

const rice = SUPPLY_CATALOG.products.find((product) => product.id === "food.rice-white-1kg")!;
/** The rice with a gift and a food energy that do not cite its size, for the cases that change the size. */
const plainRice: SupplyProduct = {
  ...rice,
  gives: [{ resource: "food.rice-white-dry", amount: { read: true, amount: 1, unit: "kg", definition: "The product is 1 kg of dry rice." } }],
  energy: { read: true, amount: 3650, unit: "kcal", fact: "fdc.rice-white" },
};
/** This function gives the reference catalog with one product in place of the rice. */
const withProduct = (product: SupplyProduct): SupplyCatalog => ({ ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.id === rice.id ? product : each)) });

describe("the reference catalog of supplies", () => {
  it("passes the gate: each fact cites a source with a license, and each unit converts to the unit of its resource", () => {
    expect(errors(SUPPLY_CATALOG)).toEqual([]);
    expect(checkSupplies(SUPPLY_CATALOG, { at: NEWEST_CHECK }).filter((finding) => finding.level === "error")).toEqual([]);
  });

  it("gives one warning for each value with no read, and no other warning", () => {
    const warnings = checkSupplies(SUPPLY_CATALOG).filter((finding) => finding.level === "warning");
    expect(warnings.map((finding) => `${finding.code} ${finding.id}`)).toEqual([
      "supplies-no-read water.jug-1gal",
      "supplies-no-read food.oats-1kg",
      "supplies-no-read food.peanut-butter-1kg",
      "supplies-no-read food.infant-formula-ready-1kg",
      "supplies-no-read food.infant-formula-ready-1kg",
      "supplies-no-read food.infant-formula-ready-1kg",
      "supplies-no-read food.infant-formula-ready-2floz",
      "supplies-no-read food.infant-formula-ready-2floz",
      "supplies-no-read food.infant-formula-ready-8floz",
      "supplies-no-read food.infant-formula-ready-8floz",
      "supplies-no-read food.infant-formula-ready-32floz",
      "supplies-no-read food.infant-formula-ready-32floz",
      "supplies-no-read food.infant-formula-powder-1kg",
      "supplies-no-read food.infant-formula-powder-1kg",
      "supplies-no-read food.soup-can",
      "supplies-no-read light.flashlight",
      "supplies-no-read light.flashlight",
      "supplies-no-read power.aa-alkaline",
      "supplies-no-read heat.sleeping-bag",
      "supplies-no-read heat.stove-canister-1-burner",
      "supplies-no-read heat.stove-propane-2-burner",
      "supplies-no-read heat.stove-butane-1-burner",
      "supplies-no-read fuel.isobutane-canister-227g",
      "supplies-no-read first-aid.kit",
      "supplies-no-read communication.noaa-radio",
      "supplies-no-read communication.noaa-radio",
      "supplies-no-read communication.am-fm-radio",
      "supplies-no-read communication.frs-radio-pair",
      "supplies-no-read communication.mesh-text-node",
      "supplies-no-read communication.mesh-text-node",
      "supplies-no-read power.anker-737",
      "supplies-no-read power.anker-737",      "supplies-no-read protection.respirator-n95",
      "supplies-no-read protection.respirator-p100",
      "supplies-no-read protection.respirator-elastomeric-half",
      "supplies-no-read protection.respirator-elastomeric-full",
      "supplies-no-read protection.filter-p100",
      "supplies-no-read protection.cartridge-organic-vapor",
      "supplies-no-read protection.cartridge-acid-gas",
      "supplies-no-read protection.cartridge-combination",
      "supplies-no-read protection.duct-tape",
      "supplies-no-read protection.plastic-sheet",
      "supplies-no-read protection.co-alarm",
    ]);
  });

  it("has a product of each supply kind, and a cited basis or a no read of the basis for each product that gives no stored resource", () => {
    expect(new Set(SUPPLY_CATALOG.products.map((product) => product.kind))).toEqual(new Set(SUPPLY_KINDS));
    for (const product of SUPPLY_CATALOG.products.filter((each) => each.gives.length === 0)) expect(product.basis ?? product.noBasis, product.id).toBeDefined();
    expect(SUPPLY_CATALOG.products.filter((product) => product.noBasis !== undefined).map((product) => product.id)).toEqual(["communication.mesh-text-node"]);
  });

  it("refuses a basis that is not a fact of the catalog, and counts a basis as a use of its fact", () => {
    const radio = SUPPLY_CATALOG.products.find((product) => product.id === "communication.noaa-radio")!;
    const products = (basis: string | undefined): SupplyCatalog => ({ ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.id === radio.id ? { ...radio, basis } : each)) });
    expect(errors(products("unknown"))).toEqual(["supplies-fact"]);
    expect(errors(products(undefined))).toEqual(["supplies-basis"]);
    expect(errors({ ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.id === radio.id ? { ...radio, basis: undefined, gives: SUPPLY_CATALOG.products.find((each) => each.id === "water.container-1gal")!.gives } : each)) })).toEqual([]);
    // Each product with the basis of the radio fact loses its basis. Then the fact has no use.
    const noRadioBasis: SupplyCatalog = { ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.basis === radio.basis ? { ...each, basis: undefined } : each)) };
    const unused = checkSupplies(noRadioBasis).filter((finding) => finding.code === "supplies-unused");
    expect(unused.map((finding) => finding.id)).toEqual(["ready.kit-radio"]);
  });

  it("gives a warning for a no read of the basis, and refuses a basis with a no read or a bad no read", () => {
    const mesh = SUPPLY_CATALOG.products.find((product) => product.id === "communication.mesh-text-node")!;
    const withMesh = (product: SupplyProduct): SupplyCatalog => ({ ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.id === mesh.id ? product : each)) });
    expect(errors(withMesh(mesh))).toEqual([]);
    expect(checkSupplies(withMesh(mesh)).filter((finding) => finding.id === mesh.id && finding.level === "warning").map((finding) => finding.message)[0]).toMatch(/basis .* no read/);
    expect(errors(withMesh({ ...mesh, noBasis: undefined }))).toEqual(["supplies-basis"]);
    expect(errors(withMesh({ ...mesh, basis: "redcross.kit-two-way-radios" }))).toEqual(["supplies-basis"]);
    expect(errors(withMesh({ ...mesh, noBasis: { read: true } as unknown as SupplyProduct["noBasis"] }))).toEqual(["supplies-basis"]);
    expect(errors(withMesh({ ...mesh, noBasis: null as unknown as SupplyProduct["noBasis"] }))).toEqual(["supplies-amount", "supplies-basis"]);
    expect(codes(withMesh({ ...mesh, noBasis: { read: false, why: " " } }))).toContain("supplies-no-reason");
  });

  it("examines each note of a product, and counts a note as a use of its fact", () => {
    const radio = SUPPLY_CATALOG.products.find((product) => product.id === "communication.frs-radio-pair")!;
    const withRadio = (product: SupplyProduct): SupplyCatalog => ({ ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.id === radio.id ? product : each)) });
    expect(radio.notes).toContain("ecfr.gmrs-license");
    expect(errors(withRadio({ ...radio, notes: [...radio.notes!, "unknown"] }))).toEqual(["supplies-fact"]);
    expect(errors(withRadio({ ...radio, notes: [...radio.notes!, radio.notes![0]!] }))).toEqual(["supplies-twice"]);
    expect(errors(withRadio({ ...radio, notes: "ecfr.frs-power" as unknown as string[] }))).toEqual(["supplies-fact"]);
    const unused = checkSupplies(withRadio({ ...radio, notes: undefined })).filter((finding) => finding.code === "supplies-unused");
    expect(unused.map((finding) => finding.id)).toEqual(radio.notes);
  });

  it("gives the food energy of ready-to-feed infant formula in its own resource, so only the infant draw uses it", () => {
    expect(giftsOf(SUPPLY_CATALOG, "food.infant-formula-ready-1kg", 3)).toEqual([{ resource: "food.infant-formula-ready", read: true, amount: 1890, unit: "kcal" }]);
    expect(supplyWants(SUPPLY_CATALOG).map((want) => want.product)).not.toContain("food.infant-formula-ready-1kg");
  });

  it("gives each bottle of formula its size from its cited volume, and the bottle as its container", () => {
    // The FDC item 172319 gives 30.4 g in 1 fl oz and 63 kcal in 100 g. The branded items give bottles of 2, 8 and 32 fl oz.
    for (const floz of [2, 8, 32]) {
      const bottle = SUPPLY_CATALOG.products.find((each) => each.id === `food.infant-formula-ready-${String(floz)}floz`);
      expect(bottle?.size).toMatchObject({ read: true, amount: expect.closeTo(30.4 * floz, 9), unit: "g" });
      expect(bottle?.opened?.container).toMatchObject({ read: true, amount: expect.closeTo(30.4 * floz, 9), unit: "g", size: true });
      expect(giftsOf(SUPPLY_CATALOG, bottle?.id ?? "", 1)).toEqual([{ resource: "food.infant-formula-ready", read: true, amount: expect.closeTo(0.63 * 30.4 * floz, 9), unit: "kcal" }]);
    }
  });

  it("gives infant formula powder in kg of its own resource, so no draw takes it before a converter mixes it with water", () => {
    expect(giftsOf(SUPPLY_CATALOG, "food.infant-formula-powder-1kg", 2)).toEqual([{ resource: "food.infant-formula-powder", read: true, amount: 2, unit: "kg" }]);
    expect(SUPPLY_CATALOG.resources.find((resource) => resource.code === "food.infant-formula-powder")).toMatchObject({ unit: "kg", kind: "food" });
    expect(supplyWants(SUPPLY_CATALOG).map((want) => want.product)).not.toContain("food.infant-formula-powder-1kg");
    const powder = SUPPLY_CATALOG.products.find((product) => product.id === "food.infant-formula-powder-1kg");
    // 524 kcal in 100 g (FDC 173554) times 1 kg is 5240 kcal. The product has no cook facts and no opened container.
    expect(powder?.energy).toMatchObject({ read: true, amount: 5240, unit: "kcal" });
    expect(powder?.cook).toBeUndefined();
    expect(powder?.opened).toBeUndefined();
    expect(checkSupplies(SUPPLY_CATALOG).filter((finding) => finding.id === "food.infant-formula-powder-1kg" && finding.level === "error")).toEqual([]);
  });

  it("gives the food energy of peanut butter in kcal, because it goes to the food need with no converter", () => {
    expect(giftsOf(SUPPLY_CATALOG, "food.peanut-butter-1kg", 2)).toEqual([{ resource: "food.no-cook", read: true, amount: 11960, unit: "kcal" }]);
  });

  it("gives the water of a jug of 1 gal in litres, exactly as the definition of the gallon", () => {
    expect(giftsOf(SUPPLY_CATALOG, "water.jug-1gal", 4)).toEqual([{ resource: "water.bottled", read: true, amount: 4 * 3.785411784, unit: "L" }]);
  });

  it("gives commercially bottled water its own resource, and tap water stays water.stored", () => {
    const unit = (code: string): string | undefined => SUPPLY_CATALOG.resources.find((resource) => resource.code === code)?.unit;
    expect(unit("water.bottled")).toBe("L");
    expect(unit("water.bottled")).toBe(unit("water.stored"));
    expect(giftsOf(SUPPLY_CATALOG, "water.container-1gal", 2)).toEqual([{ resource: "water.stored", read: true, amount: 2 * 3.785411784, unit: "L" }]);
    const bottled = SUPPLY_CATALOG.products.filter((product) => product.gives.some((gift) => gift.resource === "water.bottled"));
    expect(bottled.map((product) => [product.id, product.title])).toEqual([["water.jug-1gal", "Drinking water, commercially bottled, in a jug of 1 gal"]]);
  });

  it("gives each protection item one count of its class, and the tape and the sheet in a length and an area", () => {
    const protection = SUPPLY_CATALOG.products.filter((product) => product.kind === "protection");
    expect(protection.map((product) => product.id)).toEqual([
      "protection.respirator-n95",
      "protection.respirator-p100",
      "protection.respirator-elastomeric-half",
      "protection.respirator-elastomeric-full",
      "protection.filter-p100",
      "protection.cartridge-organic-vapor",
      "protection.cartridge-acid-gas",
      "protection.cartridge-combination",
      "protection.duct-tape",
      "protection.plastic-sheet",
      "protection.co-alarm",
    ]);
    for (const product of protection.slice(0, 8)) {
      const gifts = giftsOf(SUPPLY_CATALOG, product.id, 3);
      expect(gifts, product.id).toEqual([{ resource: product.gives[0]!.resource, read: true, amount: 3, unit: "{each}" }]);
    }
    expect(giftsOf(SUPPLY_CATALOG, "protection.duct-tape", 2)).toEqual([{ resource: "tape.duct", read: true, amount: expect.closeTo(2 * 54.864, 9), unit: "m" }]);
    expect(giftsOf(SUPPLY_CATALOG, "protection.plastic-sheet", 1)).toEqual([{ resource: "sheet.plastic", read: true, amount: expect.closeTo(23.22576, 9), unit: "m^2" }]);
    const kinds = new Map(SUPPLY_CATALOG.resources.map((resource) => [resource.code, resource.kind]));
    for (const product of protection) for (const gift of product.gives) expect(kinds.get(gift.resource), product.id).toBe("protection");
  });

  it("keeps a gift with no read as no read, not as 0", () => {
    const [gift] = giftsOf(SUPPLY_CATALOG, "power.anker-737", 2);
    expect(gift?.read).toBe(false);
    expect(gift).not.toHaveProperty("amount");
  });

  it("gives a want only for a product with a part, and the product with no offer is unpriced", () => {
    const wants = supplyWants(SUPPLY_CATALOG, () => 3);
    expect(wants).toEqual([{ product: "power.anker-737", want: { brands: ["Anker"], partNumbers: ["A1289"] }, max: 3 }]);
    expect(buyCandidates(wants, [], { currency: "USD" }).unpriced.map((each) => each.product)).toEqual(["power.anker-737"]);
  });

  it("gives a size to each product with a known size, and each size converts to kg, L or a count", () => {
    const sized = SUPPLY_CATALOG.products.filter((product) => product.size !== undefined);
    expect(SUPPLY_CATALOG.products.filter((product) => product.size === undefined).map((product) => product.id)).toEqual([
      "water.container-1gal",
      "light.flashlight",
      "heat.sleeping-bag",
      "heat.stove-canister-1-burner",
      "heat.stove-propane-2-burner",
      "heat.stove-butane-1-burner",
      "first-aid.kit",
      "communication.noaa-radio",
      "communication.am-fm-radio",
      "communication.mesh-text-node",
      "power.anker-737",
      "protection.duct-tape",
      "protection.plastic-sheet",
      "protection.co-alarm",
    ]);
    for (const product of sized) {
      const size = product.size!;
      expect(size.read, product.id).toBe(true);
      if (!size.read) continue;
      const to = ["kg", "L", "{each}"].find((unit) => {
        try {
          return valueIn(quantity(size.amount, size.unit), unit) > 0;
        } catch {
          return false;
        }
      });
      expect(to, product.id).toBeDefined();
    }
    const soup = SUPPLY_CATALOG.products.find((product) => product.id === "food.soup-can")!;
    expect(soup.size).toEqual({ read: true, amount: 530, unit: "g", fact: "fdc.soup-chicken-noodle" });
  });

  it("gives the size of peanut butter in lb for a page that counts an inventory in lb", () => {
    const size = SUPPLY_CATALOG.products.find((product) => product.id === "food.peanut-butter-1kg")!.size;
    expect(size?.read).toBe(true);
    if (size?.read !== true) return;
    expect(valueIn(quantity(size.amount, size.unit), "lb")).toBeCloseTo(2.2046, 4);
  });

  it("refuses an unknown product id, and a count of units that is not a finite number of 0 or more", () => {
    expect(() => giftsOf(SUPPLY_CATALOG, "unknown", 1)).toThrow(RangeError);
    for (const units of [Number.NaN, -1, Number.POSITIVE_INFINITY]) expect(() => giftsOf(SUPPLY_CATALOG, "water.jug-1gal", units), String(units)).toThrow(RangeError);
    expect(giftsOf(SUPPLY_CATALOG, "water.jug-1gal", 0)).toEqual([{ resource: "water.bottled", read: true, amount: 0, unit: "L" }]);
  });
});

describe("the gate of the catalog", () => {
  it("refuses a product two times, a resource two times and a gift of a resource two times", () => {
    expect(errors({ ...SUPPLY_CATALOG, products: [...SUPPLY_CATALOG.products, rice] })).toEqual(["supplies-twice"]);
    expect(errors({ ...SUPPLY_CATALOG, resources: [...SUPPLY_CATALOG.resources, SUPPLY_CATALOG.resources[0]!] })).toEqual(["supplies-twice"]);
    expect(errors(withProduct({ ...rice, gives: [rice.gives[0]!, rice.gives[0]!] }))).toEqual(["supplies-twice"]);
  });

  it("refuses a wrong format, an unknown kind and an unknown resource", () => {
    expect(errors({ ...SUPPLY_CATALOG, format: "other" as never })).toEqual(["supplies-format"]);
    expect(errors(withProduct({ ...rice, kind: "tools" as never }))).toEqual(["supplies-kind"]);
    expect(errors(withProduct({ ...rice, gives: [{ ...rice.gives[0]!, resource: "food.unknown" }] }))).toEqual(["supplies-resource"]);
  });

  it("refuses a bad terms address, a bad change date, a change date after the check and a bad hash of a source", () => {
    const [first, ...rest] = SUPPLY_CATALOG.sources;
    if (first === undefined) throw new Error("The catalog has no source.");
    const withSource = (fields: Partial<SupplyCatalog["sources"][number]>): SupplyCatalog => ({ ...SUPPLY_CATALOG, sources: [{ ...first, ...fields }, ...rest] });
    expect(errors(withSource({ terms: "the terms" }))).toEqual(["bad-url"]);
    expect(errors(withSource({ updated: "22.11.2026" }))).toEqual(["bad-date"]);
    expect(errors(withSource({ updated: "2999-01-01" }))).toEqual(["updated-after-check"]);
    expect(errors(withSource({ sha256: "ABC" }))).toEqual(["bad-sha256"]);
    // A source with each new field in a good form passes.
    expect(errors(withSource({ terms: "https://example.org/terms", updated: first.checked, sha256: "0".repeat(64), note: "A test." }))).toEqual([]);
  });

  it("refuses a food energy on a product that is not food, also in a unit that converts to kcal", () => {
    const battery = { ...rice, kind: "power" as const, cook: undefined, energy: { read: true as const, amount: 100, unit: "W*h", definition: "A test battery." } };
    expect(errors(withProduct(battery))).toEqual(["supplies-kind"]);
  });

  it("refuses a cited amount with an unknown fact, an amount of 0 and a unit that does not convert", () => {
    const unknownFact = codes(withProduct({ ...rice, energy: { read: true, amount: 3650, unit: "kcal", fact: "unknown" } }));
    // The fact of the rice stays in use: the food energy of its resource cites it.
    expect(unknownFact.filter((code) => code !== "supplies-no-read")).toEqual(["supplies-fact"]);
    expect(errors(withProduct({ ...rice, energy: { read: true, amount: 0, unit: "kcal", fact: "fdc.rice-white" } }))).toEqual(["supplies-amount"]);
    expect(errors(withProduct({ ...rice, energy: { read: true, amount: 3650, unit: "kg", fact: "fdc.rice-white" } }))).toEqual(["supplies-unit"]);
    expect(errors(withProduct({ ...rice, gives: [{ resource: "food.rice-white-dry", amount: { read: true, amount: 1, unit: "L", definition: "A litre." } }] }))).toEqual(["supplies-unit"]);
  });

  it("refuses an amount from JSON with no reason, with two reasons or with a blank definition, and warns of a blank no read", () => {
    const energy = (value: unknown): SupplyCatalog => withProduct({ ...rice, energy: value as SupplyProduct["energy"] });
    expect(errors(energy({ read: true, amount: 3650, unit: "kcal" }))).toEqual(["supplies-fact"]);
    expect(errors(energy({ read: true, amount: 3650, unit: "kcal", fact: "fdc.rice-white", definition: "Also a definition." }))).toEqual(["supplies-fact"]);
    expect(errors(energy({ read: true, amount: 3650, unit: "kcal", definition: "  " }))).toEqual(["supplies-fact"]);
    expect(codes(energy({ read: false, why: "" })).filter((code) => code === "supplies-no-reason")).toEqual(["supplies-no-reason"]);
    expect(codes(SUPPLY_CATALOG)).not.toContain("supplies-no-reason");
  });

  it("accepts a scaled amount that is the rate times the amount, and refuses another amount", () => {
    const energy = rice.energy as Extract<SupplyProduct["energy"], { scaled: unknown }>;
    const scaled = (change: Partial<typeof energy>): SupplyCatalog => withProduct({ ...rice, energy: { ...energy, ...change } as SupplyProduct["energy"] });
    // 365 kcal in 100 g times 1 kg is 3650 kcal, also in another unit of energy.
    expect(errors(scaled({}))).toEqual([]);
    expect(errors(scaled({ amount: 3650 * 4.184, unit: "kJ" }))).toEqual([]);
    expect(errors(scaled({ amount: 3600 }))).toEqual(["supplies-amount"]);
    expect(checkSupplies(scaled({ amount: 3600 })).find((finding) => finding.code === "supplies-amount")?.message).toContain("gives 3650 kcal");
    // The amount of the reason is the size of the can, and the size cites a fact: 41 kcal in 100 g times 530 g.
    const soup = SUPPLY_CATALOG.products.find((product) => product.id === "food.soup-can")!;
    expect(soup.energy).toMatchObject({ amount: 217.3, scaled: { of: { amount: 530, unit: "g", size: true } } });
    expect(soup.size).toMatchObject({ amount: 530, unit: "g", fact: "fdc.soup-chicken-noodle" });
  });

  it("accepts an amount that cites the size and is equal to it, and refuses another amount", () => {
    const energy = rice.energy as Extract<SupplyProduct["energy"], { scaled: unknown }>;
    const gift = rice.gives[0]!;
    const withGift = (amount: unknown): SupplyCatalog => withProduct({ ...rice, gives: [{ ...gift, amount: amount as typeof gift.amount }] });
    // The gift and the amount of the scaled energy of the rice cite its size of 1 kg.
    expect(gift.amount).toEqual({ read: true, amount: 1, unit: "kg", size: true });
    expect(energy.scaled.of).toEqual({ amount: 1, unit: "kg", size: true });
    expect(errors(withGift({ read: true, amount: 1000, unit: "g", size: true }))).toEqual([]);
    expect(errors(withGift({ read: true, amount: 2, unit: "kg", size: true }))).toEqual(["supplies-amount"]);
    expect(checkSupplies(withGift({ read: true, amount: 2, unit: "kg", size: true })).find((finding) => finding.code === "supplies-amount")?.message).toContain("the size that it cites is 1 kg");
    // A scaled energy of 2 kg on a product of 1 kg: the rate times the amount is good, and the amount is not the size.
    expect(errors(withProduct({ ...rice, energy: { ...energy, amount: 7300, scaled: { ...energy.scaled, of: { amount: 2, unit: "kg", size: true } } } }))).toEqual(["supplies-amount"]);
    // An amount in a unit that does not convert to the unit of the size.
    expect(errors(withProduct({ ...rice, energy: { ...energy, scaled: { ...energy.scaled, of: { amount: 1, unit: "L", size: true } } } }))).toEqual(["supplies-unit", "supplies-unit"]);
    // A field size that is not true, from JSON.
    expect(errors(withGift({ read: true, amount: 1, unit: "kg", size: false }))).toEqual(["supplies-fact"]);
  });

  it("refuses an amount that cites the size of a product with no read size, and a size that cites itself", () => {
    // The gift and the amount of the scaled energy cite the size: each gives one error.
    expect(errors(withProduct({ ...rice, size: undefined }))).toEqual(["supplies-fact", "supplies-fact"]);
    expect(errors(withProduct({ ...rice, size: { read: false, why: "The label is not read yet." } }))).toEqual(["supplies-fact", "supplies-fact"]);
    expect(errors(withProduct({ ...rice, size: { read: true, amount: 1, unit: "kg", size: true } }))).toEqual(["supplies-fact", "supplies-fact", "supplies-fact"]);
    // A size that cites itself through a scaled reason: a rate of 1 kg in 1 kg times the size.
    const loop = { read: true, amount: 1, unit: "kg", scaled: { rate: { amount: 1, unit: "kg", per: { amount: 1, unit: "kg" }, fact: "fdc.rice-white" }, of: { amount: 1, unit: "kg", size: true } } } as const;
    expect(errors(withProduct({ ...plainRice, size: loop }))).toEqual(["supplies-fact"]);
    expect(errors(withProduct({ ...rice, size: loop }))).toEqual(["supplies-fact", "supplies-fact", "supplies-fact"]);
    // JSON can give a text or null in place of the amount of a scaled size. The gate does not throw.
    for (const of of ["1 kg", null]) expect(() => checkSupplies(withProduct({ ...rice, size: { ...loop, scaled: { ...loop.scaled, of } } as unknown as SupplyProduct["size"] }))).not.toThrow();
  });

  it("gives one error for an amount of 0 that cites the size, and one for a size of 0", () => {
    const gift = rice.gives[0]!;
    expect(errors(withProduct({ ...rice, gives: [{ ...gift, amount: { read: true, amount: 0, unit: "kg", size: true } }] }))).toEqual(["supplies-amount"]);
    expect(errors(withProduct({ ...rice, size: { read: true, amount: 0, unit: "kg", definition: "A test." } }))).toEqual(["supplies-amount"]);
  });

  it("cites the size or a fact in each gift and each amount of a scaled reason in the unit of the size", () => {
    // A definition in the unit of the size is a second copy of the size that the gate does not compare.
    const copies = (catalog: SupplyCatalog): string[] =>
      catalog.products.flatMap((product) => {
        const size = product.size;
        if (size === undefined || !size.read) return [];
        const cited = [product.energy, ...product.gives.map((gift) => gift.amount)];
        const amounts = [...product.gives.map((gift) => gift.amount), ...cited.flatMap((value) => (value?.read === true && value.scaled !== undefined ? [value.scaled.of] : []))];
        return amounts.some((value) => "definition" in value && value.definition !== undefined && convertible(value.unit, size.unit)) ? [product.id] : [];
      });
    expect(copies(SUPPLY_CATALOG)).toEqual([]);
    expect(copies(withProduct(plainRice))).toEqual([rice.id]);
  });

  it("refuses a scaled reason with an unknown fact, a bad factor or a unit that does not convert, and does not throw", () => {
    const energy = rice.energy as Extract<SupplyProduct["energy"], { scaled: unknown }>;
    const reason = (change: unknown): SupplyCatalog => withProduct({ ...rice, energy: { ...energy, scaled: change } as SupplyProduct["energy"] });
    // An amount with a definition, so that each case gives only the finding of its factor, and no finding of the size.
    const { rate } = energy.scaled;
    const of = { amount: 1, unit: "kg", definition: "The product is 1 kg of dry rice." };
    expect(errors(reason({ rate: { ...rate, fact: "unknown" }, of }))).toContain("supplies-fact");
    expect(errors(reason({ rate, of: { amount: 1, unit: "kg", fact: "unknown" } }))).toContain("supplies-fact");
    expect(errors(reason({ rate, of: { amount: 1, unit: "kg", fact: "fdc.rice-white", definition: "Also a definition." } }))).toEqual(["supplies-fact"]);
    expect(errors(reason({ rate, of: { amount: 1, unit: "kg", definition: " " } }))).toEqual(["supplies-fact"]);
    expect(errors(reason({ rate: { ...rate, per: { amount: 0, unit: "g" } }, of }))).toEqual(["supplies-amount"]);
    expect(errors(reason({ rate, of: { ...of, unit: "foo" } }))).toEqual(["supplies-unit"]);
    expect(errors(reason({ rate, of: { ...of, amount: "1" } }))).toEqual(["supplies-amount"]);
    // kcal in 100 g times 1 L is not an energy.
    expect(errors(reason({ rate, of: { ...of, unit: "L" } }))).toEqual(["supplies-unit"]);
    expect(errors(reason({ rate }))).toEqual(["supplies-fact"]);
    expect(errors(reason(undefined))).toEqual(["supplies-fact"]);
    expect(errors(withProduct({ ...rice, energy: { ...energy, fact: "fdc.rice-white" } as unknown as SupplyProduct["energy"] }))).toEqual(["supplies-fact"]);
  });

  it("gives a finding and does not throw for an amount that quantity refuses", () => {
    const energy = rice.energy as Extract<SupplyProduct["energy"], { scaled: unknown }>;
    const butter = SUPPLY_CATALOG.products.find((product) => product.id === "food.peanut-butter-1kg")!;
    const withButter = (product: SupplyProduct): SupplyCatalog => ({ ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.id === butter.id ? product : each)) });
    const cited = (amount: unknown): SupplyCatalog => withProduct({ ...rice, energy: { read: true, amount, unit: "kcal", fact: "fdc.rice-white" } as SupplyProduct["energy"] });
    // A food energy that is not a finite number, also with a scaled reason.
    for (const amount of [Number.NaN, "3650", undefined, Number.POSITIVE_INFINITY]) expect(errors(cited(amount))).toEqual(["supplies-amount"]);
    expect(errors(withProduct({ ...rice, energy: { ...energy, amount: Number.NaN } }))).toEqual(["supplies-amount"]);
    // A gift in kcal that is not a finite number.
    const gift = butter.gives[0]!;
    expect(errors(withButter({ ...butter, gives: [{ ...gift, amount: { ...gift.amount, amount: Number.NaN } as typeof gift.amount }] }))).toContain("supplies-amount");
    // A factor in a level unit, and factors whose product overflows.
    const { rate, of } = energy.scaled;
    const defined = { amount: 1, unit: "dB", definition: "The product is 1 kg of dry rice." };
    expect(errors(withProduct({ ...rice, energy: { ...energy, scaled: { rate, of: defined } } }))).toEqual(["supplies-unit"]);
    const overflow = { ...energy, scaled: { rate: { ...rate, amount: 1e300, per: { amount: 1e-300, unit: "g" } }, of } };
    expect(errors(withProduct({ ...rice, energy: overflow }))).toEqual(["supplies-amount"]);
  });

  it("refuses a food energy that is not equal to a gift of the product in a unit of energy", () => {
    const butter = SUPPLY_CATALOG.products.find((product) => product.id === "food.peanut-butter-1kg")!;
    const withButter = (product: SupplyProduct): SupplyCatalog => ({ ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.id === butter.id ? product : each)) });
    expect(errors(withButter(butter))).toEqual([]);
    expect(errors(withButter({ ...butter, energy: { read: true, amount: 5000, unit: "kcal", definition: "A test." } }))).toEqual(["supplies-energy"]);
    expect(errors(withButter({ ...butter, energy: { read: true, amount: 5980 * 4.184, unit: "kJ", definition: "A test." } }))).toEqual([]);
    // A gift whose conversion to kcal overflows is not equal to the food energy.
    const gift = butter.gives[0]!;
    expect(errors(withButter({ ...butter, gives: [{ ...gift, amount: { read: true, amount: 1e308, unit: "kW·h", definition: "A test." } }] }))).toContain("supplies-energy");
    // A gift in another resource, for example the mass of a food, is not compared.
    expect(errors(withProduct({ ...rice, energy: { read: true, amount: 100, unit: "kcal", definition: "A test." } }))).toEqual([]);
  });

  it("compares the food energy with the sum of the gifts of food resources in a unit of energy, and not with a battery", () => {
    const butter = SUPPLY_CATALOG.products.find((product) => product.id === "food.peanut-butter-1kg")!;
    const gift = butter.gives[0]!;
    const half = { read: true, amount: 2990, unit: "kcal", definition: "A test." } as const;
    // A food resource of the test in kcal, next to food.no-cook.
    const catalog = (product: SupplyProduct): SupplyCatalog => ({
      ...SUPPLY_CATALOG,
      resources: [...SUPPLY_CATALOG.resources, { code: "food.test-ready", unit: "kcal", title: "A test resource", kind: "food" }],
      products: SUPPLY_CATALOG.products.map((each) => (each.id === butter.id ? product : each)),
    });
    // Two food gifts of 2990 kcal each sum to the 5980 kcal of the food energy. One alone does not.
    const two = { ...butter, gives: [{ ...gift, amount: half }, { resource: "food.test-ready", amount: half }] };
    expect(errors(catalog(two))).toEqual([]);
    expect(errors(catalog({ ...butter, gives: [{ ...gift, amount: half }] }))).toEqual(["supplies-energy"]);
    expect(checkSupplies(catalog({ ...two, gives: [two.gives[0]!, { resource: "food.test-ready", amount: { ...half, amount: 1000 } }] })).find((finding) => finding.code === "supplies-energy")?.message).toContain(
      "gives 3990 kcal of food energy in its gifts (food.no-cook, food.test-ready)",
    );
    // A gift with no read makes the sum unknown: the gate gives its warning, and no error of the energy.
    expect(errors(catalog({ ...two, gives: [two.gives[0]!, { resource: "food.test-ready", amount: { read: false, why: "The label is not read." } }] }))).toEqual([]);
    // A food gift of 0 kcal, or a gift of a resource that is not in the catalog, gives its own error and no error of the energy.
    expect(errors(catalog({ ...two, gives: [two.gives[0]!, { resource: "food.test-ready", amount: { ...half, amount: 0 } }] }))).toEqual(["supplies-amount"]);
    expect(errors(catalog({ ...butter, gives: [{ ...gift, amount: half }, { resource: "food.unknown", amount: half }] }))).toEqual(["supplies-resource"]);
    // A sum that overflows has no finite value, and the message does not print Infinity.
    const huge = { read: true, amount: 1e308, unit: "kcal", definition: "A test." } as const;
    const overflow = checkSupplies(catalog({ ...two, gives: [{ ...gift, amount: huge }, { resource: "food.test-ready", amount: huge }] })).find((finding) => finding.code === "supplies-energy");
    expect(overflow?.message).toContain("more kcal than the largest finite number");
    expect(overflow?.message).not.toContain("Infinity");
    // A gift of a battery in Wh is not food energy, so the gate does not compare it with the food energy.
    expect(errors(catalog({ ...butter, gives: [...butter.gives, { resource: "energy.battery", amount: { read: true, amount: 10, unit: "Wh", definition: "A test." } }] }))).toEqual([]);
  });

  it("takes the sum as a lower limit when a food gift is in a mass, for example dry rice next to a ready meal", () => {
    const meal = { resource: "food.no-cook", amount: { read: true, amount: 500, unit: "kcal", definition: "A test." } } as const;
    const kit = (amount: number): SupplyCatalog => withProduct({ ...plainRice, gives: [...plainRice.gives, meal], energy: { read: true, amount, unit: "kcal", definition: "A test." } });
    // The true total is 3650 kcal of rice and 500 kcal of the meal. The sum of the gifts in kcal is 500 kcal.
    expect(errors(kit(4150))).toEqual([]);
    expect(errors(kit(500))).toEqual([]);
    expect(errors(kit(400))).toEqual(["supplies-energy"]);
    expect(checkSupplies(kit(400)).find((finding) => finding.code === "supplies-energy")?.message).toContain("must not be more than the food energy");
  });

  it("refuses a resource with a kind that is not a supply kind", () => {
    const resources = SUPPLY_CATALOG.resources.map((resource) => (resource.code === "food.no-cook" ? { ...resource, kind: "snacks" as never } : resource));
    expect(errors({ ...SUPPLY_CATALOG, resources })).toEqual(["supplies-kind"]);
    expect(SUPPLY_CATALOG.resources.map((resource) => resource.kind)).toEqual(["water", "water", "food", "food", "food", "food", "food", "food", "food", "food", "food", "food", "food", "food", "power", "power", "heat", "heat", "heat", "protection", "protection", "protection", "protection", "protection", "protection", "protection", "protection", "protection", "protection"]);
  });

  it("refuses a unit from JSON that is not a known unit, in an amount and in a resource, and does not throw", () => {
    const foo = withProduct({ ...rice, energy: { read: true, amount: 3650, unit: "foo", fact: "fdc.rice-white" } });
    expect(errors(foo)).toEqual(["supplies-unit"]);
    expect(checkSupplies(foo).find((finding) => finding.code === "supplies-unit")?.message).toContain("not a known unit");
    expect(errors(withProduct({ ...rice, energy: { read: true, amount: 3650, unit: 5 as unknown as string, fact: "fdc.rice-white" } }))).toEqual(["supplies-unit"]);
    const resources = SUPPLY_CATALOG.resources.map((each) => (each.code === "food.rice-white-dry" ? { ...each, unit: "foo" } : each));
    expect(errors({ ...SUPPLY_CATALOG, resources })).toEqual(["supplies-unit"]);
  });

  it("refuses a size of 0, a size with an unknown fact, and a size that is not a mass, a volume or a count, and does not throw", () => {
    const size = (value: unknown): SupplyCatalog => withProduct({ ...plainRice, size: value as SupplyProduct["size"] });
    expect(errors(size({ read: true, amount: 0, unit: "kg", definition: "A test." }))).toEqual(["supplies-amount"]);
    expect(errors(size({ read: true, amount: 1, unit: "kg", fact: "unknown" }))).toEqual(["supplies-fact"]);
    for (const unit of ["h", "kcal", "USD", "g/{each}", "L/{each}", "{each}/{can}"]) {
      expect(() => checkSupplies(size({ read: true, amount: 1, unit, definition: "A test." })), unit).not.toThrow();
      expect(errors(size({ read: true, amount: 1, unit, definition: "A test." })), unit).toEqual(["supplies-unit"]);
    }
    expect(errors(size({ read: true, amount: 1, unit: "foo", definition: "A test." }))).toEqual(["supplies-unit"]);
    for (const unit of ["g", "lb", "L", "gal", "{each}", "{can}"]) expect(errors(size({ read: true, amount: 1, unit, definition: "A test." })), unit).toEqual([]);
    const noRead = checkSupplies(size({ read: false, why: "The label is not read." })).filter((finding) => finding.id === rice.id);
    expect(noRead.map((finding) => `${finding.level} ${finding.code}`)).toEqual(["warning supplies-no-read"]);
  });

  it("refuses a count for each person of 0, not read, with an unknown fact, or in a unit that is not one bare count", () => {
    const perPerson = (value: unknown): SupplyCatalog => withProduct({ ...rice, perPerson: value as SupplyProduct["perPerson"] });
    expect(errors(perPerson({ read: true, amount: 0, unit: "{each}", definition: "A test." }))).toEqual(["supplies-amount"]);
    expect(errors(perPerson({ read: true, amount: 1, unit: "{each}", fact: "unknown" }))).toEqual(["supplies-fact"]);
    for (const value of [{ read: false, why: "The list is not read." }, { amount: 1, unit: "{each}", definition: "A test." }]) expect(errors(perPerson(value))).toEqual(["supplies-amount"]);
    for (const unit of ["kg", "L", "h", "{each}/{person}", "foo"]) {
      expect(() => checkSupplies(perPerson({ read: true, amount: 1, unit, definition: "A test." })), unit).not.toThrow();
      expect(errors(perPerson({ read: true, amount: 1, unit, definition: "A test." })), unit).toEqual(["supplies-unit"]);
    }
    for (const unit of ["{each}", "{bag}"]) expect(errors(perPerson({ read: true, amount: 1, unit, definition: "A test." })), unit).toEqual([]);
  });

  it("gives the sleeping bag a count for each person from its cited fact, and no other product has one", () => {
    const counted = SUPPLY_CATALOG.products.filter((product) => product.perPerson !== undefined);
    expect(counted.map((product) => [product.id, product.perPerson])).toEqual([["heat.sleeping-bag", { read: true, amount: 1, unit: "{each}", fact: "ready.kit-sleeping-bag" }]]);
    expect(SUPPLY_CATALOG.facts.find((fact) => fact.id === "ready.kit-sleeping-bag")?.text).toContain("for each person");
  });

  it("gives the count of units of a product for each person times the persons, and 1 to each other product", () => {
    const bag = SUPPLY_CATALOG.products.find((product) => product.id === "heat.sleeping-bag")!;
    const radio = SUPPLY_CATALOG.products.find((product) => product.id === "communication.noaa-radio")!;
    for (const people of [0, 1, 4]) {
      expect(kitMax(people)(bag), String(people)).toBe(people);
      expect(kitMax(people)(radio), String(people)).toBe(1);
    }
    const each = (amount: number): SupplyProduct => ({ ...bag, perPerson: { read: true, amount, unit: "{each}", definition: "A test." } });
    expect(kitMax(3)(each(0.5))).toBe(2);
    // A product of two doubles goes past a whole count: 1.1 * 50 is 55.00000000000001 and 0.14 * 50 is 7.000000000000001.
    expect(kitMax(50)(each(1.1))).toBe(55);
    expect(kitMax(50)(each(0.14))).toBe(7);
    expect(kitMax(50)(each(0.141))).toBe(8);
    expect(supplyWants({ ...SUPPLY_CATALOG, products: [{ ...bag, want: { brands: ["Test"], partNumbers: ["T-1"] } }] }, kitMax(4))).toEqual([{ product: bag.id, want: { brands: ["Test"], partNumbers: ["T-1"] }, max: 4 }]);
    for (const people of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => kitMax(people), String(people)).toThrow(RangeError);
  });

  it("gives one unit for each k persons exactly, where a decimal count for each person cannot hold 1/k", () => {
    const bag = SUPPLY_CATALOG.products.find((product) => product.id === "heat.sleeping-bag")!;
    const forK = (amount: number, forPersons: number): SupplyProduct => ({ ...bag, perPerson: { read: true, amount, unit: "{each}", definition: "A test." }, forPersons });
    const tent = forK(1, 3);
    expect([0, 1, 2, 3, 4, 6, 7, 9, 10].map((people) => kitMax(people)(tent))).toEqual([0, 1, 1, 1, 2, 2, 3, 3, 4]);
    expect(kitMax(4)(forK(2, 3))).toBe(3);
    expect(kitMax(5)(forK(1, 1))).toBe(kitMax(5)(bag));
    // The decimal 0.333 is not 1/3: for 3000 persons it gives 999 units, and 1 for each 3 persons gives 1000.
    expect(kitMax(3000)(forK(0.333, 1))).toBe(999);
    expect(kitMax(3000)(tent)).toBe(1000);
  });

  it("refuses a count of persons that is not a whole number of 1 or more, or that has no count for each person", () => {
    const bag = SUPPLY_CATALOG.products.find((product) => product.id === "heat.sleeping-bag")!;
    const withK = (forPersons: unknown): SupplyCatalog => ({ ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((product) => (product.id === bag.id ? { ...bag, forPersons: forPersons as number } : product)) });
    expect(errors(withK(3))).toEqual([]);
    for (const value of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "3", null]) expect(errors(withK(value)), String(value)).toEqual(["supplies-amount"]);
    expect(errors(withProduct({ ...rice, forPersons: 3 }))).toEqual(["supplies-amount"]);
  });

  it("refuses a FoodKeeper id that is not a whole number more than 0, and a shelf life in a unit that is not a time", () => {
    expect(errors(withProduct({ ...rice, shelf: { read: true, foodKeeper: 0 } }))).toEqual(["supplies-shelf"]);
    expect(errors(withProduct({ ...rice, shelf: { read: true, amount: 2, unit: "kg", definition: "A wrong unit." } }))).toEqual(["supplies-unit"]);
  });

  it("finds each FoodKeeper id of the reference catalog in the FoodKeeper data of @mark1russell7/stock", () => {
    const foodKeeper = new Set(FOODKEEPER_PRODUCTS.map((product) => product.id));
    expect(checkSupplies(SUPPLY_CATALOG, { foodKeeper }).filter((finding) => finding.level === "error")).toEqual([]);
    expect(checkSupplies(SUPPLY_CATALOG, { foodKeeper: [...foodKeeper], at: NEWEST_CHECK }).filter((finding) => finding.level === "error")).toEqual([]);
  });

  it("refuses a FoodKeeper id that is not in the known ids, and examines no id with no option", () => {
    const foodKeeper = new Set(FOODKEEPER_PRODUCTS.map((product) => product.id));
    const missing = Math.max(...foodKeeper) + 1;
    const catalog = withProduct({ ...rice, shelf: { read: true, foodKeeper: missing } });
    const found = checkSupplies(catalog, { foodKeeper }).filter((finding) => finding.level === "error");
    expect(found.map((finding) => `${finding.code} ${finding.id}`)).toEqual([`supplies-shelf ${rice.id}`]);
    expect(found[0]?.message).toContain(`The FoodKeeper id ${String(missing)} of the product ${rice.id} is not in the known FoodKeeper ids.`);
    expect(checkSupplies(catalog, { foodKeeper: [] }).map((finding) => finding.code)).toContain("supplies-shelf");
    // With no option, the gate gives the same findings as before: it does not examine the id against the data.
    expect(errors(catalog)).toEqual([]);
    expect(checkSupplies(catalog)).toEqual(checkSupplies(SUPPLY_CATALOG));
    expect(checkSupplies(SUPPLY_CATALOG, { foodKeeper })).toEqual(checkSupplies(SUPPLY_CATALOG));
  });

  it("gives one error for a FoodKeeper id that is not a whole number, also with the known ids", () => {
    const foodKeeper = new Set(FOODKEEPER_PRODUCTS.map((product) => product.id));
    expect(checkSupplies(withProduct({ ...rice, shelf: { read: true, foodKeeper: 1.5 } }), { foodKeeper }).filter((finding) => finding.level === "error").map((finding) => finding.code)).toEqual(["supplies-shelf"]);
  });

  it("gives the findings of the sources and the facts from the gate of the guidebook", () => {
    const [source] = SUPPLY_CATALOG.sources;
    expect(errors({ ...SUPPLY_CATALOG, sources: [{ ...source!, url: "not an address" }, ...SUPPLY_CATALOG.sources.slice(1)] })).toEqual(["bad-url"]);
    expect(errors({ ...SUPPLY_CATALOG, facts: [...SUPPLY_CATALOG.facts, { id: "extra", use: "fact", text: "A fact.", source: "unknown" }] })).toEqual(["missing-source"]);
  });

  it("warns of a fact and a source that no product uses", () => {
    const catalog: SupplyCatalog = {
      ...SUPPLY_CATALOG,
      sources: [...SUPPLY_CATALOG.sources, { id: "spare", title: "A spare page", url: "https://www.ready.gov/spare", license: "us-public-domain", checked: "2026-11-22" }],
      facts: [...SUPPLY_CATALOG.facts, { id: "spare-fact", use: "fact", text: "A fact that no product uses.", source: "ready.water" }],
    };
    const unused = checkSupplies(catalog).filter((finding) => finding.code === "supplies-unused");
    expect(unused.map((finding) => `${finding.record} ${finding.id}`)).toEqual(["unit spare-fact", "source spare"]);
  });
});

/** This function gives an average price of the rice series of BLS, with the shape of the parser of market-sources. */
const ricePrice = (period: string, value: number, unit = "USD/lb", at = "2026-11-22T16:00:00Z"): AveragePrice => ({
  id: `bls-ap:APU0000701312:${period}`,
  source: "bls-ap",
  series: "APU0000701312",
  item: "Rice, white, long grain, uncooked, per lb. (453.6 gm)",
  area: "U.S. city average",
  period,
  price: { value, unit },
  at,
});

describe("the prices of the supplies from average prices", () => {
  it("gives the price of 1 kg of rice from the last month of its series, and a no read for the oats", () => {
    const prices = averageSupplyPrices(SUPPLY_CATALOG, [ricePrice("2026-09", 1.118), ricePrice("2026-10", 1.101)]);
    expect(prices.map((each) => each.product)).toEqual(["food.rice-white-1kg", "food.oats-1kg", "food.beans-dry-1kg", "food.peanut-butter-1kg", "food.infant-formula-ready-1kg", "food.infant-formula-ready-2floz", "food.infant-formula-ready-8floz", "food.infant-formula-ready-32floz", "food.infant-formula-powder-1kg", "food.pasta-dry-1kg", "food.flour-white-1kg", "food.soup-can"]);
    const [rice, oats, beans] = prices;
    expect(beans).toEqual({ product: "food.beans-dry-1kg", read: false, why: "The prices have no average price of the series APU0000714233 of bls-ap." });
    expect(rice).toMatchObject({ read: true, average: "bls-ap:APU0000701312:2026-10", period: "2026-10" });
    if (rice?.read !== true) return;
    expect(rice.price.unit).toBe("USD");
    // 1 lb is exactly 0.45359237 kg, so 1 kg is 1 / 0.45359237 lb.
    expect(rice.price.value).toBeCloseTo(1.101 / 0.45359237, 10);
    expect(oats).toEqual({ product: "food.oats-1kg", read: false, why: "The known series of average prices have no series of oats yet." });
  });

  it("gives a no read, not 0, for a series with no price and for a unit that does not fit the product", () => {
    expect(averageSupplyPrices(SUPPLY_CATALOG, [])[0]).toEqual({
      product: "food.rice-white-1kg",
      read: false,
      why: "The prices have no average price of the series APU0000701312 of bls-ap.",
    });
    const [volume] = averageSupplyPrices(SUPPLY_CATALOG, [ricePrice("2026-10", 1.101, "USD/L")]);
    expect(volume?.read).toBe(false);
    expect(volume).not.toHaveProperty("price");
    expect(volume?.read === false && volume.why).toContain("does not convert to USD/kg");
    const unknownUnit = { ...rice, average: { read: true as const, source: "bls-ap", series: "APU0000701312", per: { read: true as const, amount: 1, unit: "foo", definition: "A test." } } };
    expect(averageSupplyPrices(withProduct(unknownUnit), [ricePrice("2026-10", 1.101)])[0]).toMatchObject({ read: false });
    expect(errors(withProduct(unknownUnit))).toEqual(["supplies-unit"]);
  });

  it("gives a no read for a last price before the month since, and refuses a since that is not a month", () => {
    const prices = [ricePrice("2023-01", 0.95)];
    expect(averageSupplyPrices(SUPPLY_CATALOG, prices, { since: "2026-01" })[0]).toEqual({
      product: "food.rice-white-1kg",
      read: false,
      why: "The last average price of the series APU0000701312 of bls-ap is for 2023-01, before 2026-01.",
    });
    expect(averageSupplyPrices(SUPPLY_CATALOG, prices, { since: "2023-01" })[0]?.read).toBe(true);
    expect(averageSupplyPrices(SUPPLY_CATALOG, prices)[0]?.read).toBe(true);
    for (const since of ["2026", "2026-13", "x"]) expect(() => averageSupplyPrices(SUPPLY_CATALOG, prices, { since }), since).toThrow(RangeError);
  });

  it("examines the amount of the join as each other amount", () => {
    const join = { read: true as const, source: "bls-ap", series: "APU0000701312" };
    expect(errors(withProduct({ ...rice, average: { ...join, per: { read: true, amount: 0, unit: "kg", definition: "A test." } } }))).toEqual(["supplies-amount"]);
    expect(errors(withProduct({ ...rice, average: { ...join, per: { read: true, amount: 1, unit: "kg", fact: "unknown" } } }))).toEqual(["supplies-fact"]);
    expect(codes(withProduct({ ...rice, average: { read: false, why: "" } }))).toContain("supplies-no-reason");
  });

  it("gives a finding, and does not throw, for a field of a product that is null or not a record", () => {
    const raw = (change: Record<string, unknown>): SupplyCatalog => withProduct({ ...rice, ...change } as unknown as SupplyProduct);
    const join = rice.average as Extract<SupplyProduct["average"], { read: true }>;
    expect(errors(raw({ energy: null }))).toEqual(["supplies-amount"]);
    expect(errors(raw({ perPerson: 2 }))).toEqual(["supplies-amount"]);
    expect(errors(raw({ average: null }))).toEqual(["supplies-amount"]);
    expect(errors(raw({ average: { ...join, per: null } }))).toEqual(["supplies-amount"]);
    expect(errors(raw({ shelf: null }))).toEqual(["supplies-shelf"]);
    // The gift and the scaled energy cite the size, so a size of null also gives their two errors.
    expect(errors(raw({ size: null }))).toEqual(["supplies-amount", "supplies-fact", "supplies-fact"]);
    // A list of gifts that is not a list, or a gift that is not a record, gives one error and no error of the basis.
    expect(errors(raw({ gives: null }))).toEqual(["supplies-resource"]);
    expect(errors(raw({ gives: [null] }))).toEqual(["supplies-amount"]);
    expect(errors(raw({ gives: [{ resource: "food.rice-white-dry", amount: null }] }))).toEqual(["supplies-amount"]);
    // A removed food gift makes the sum of food energy unknown, so it gives no error of the energy.
    const butter = SUPPLY_CATALOG.products.find((product) => product.id === "food.peanut-butter-1kg")!;
    const half = { ...butter.gives[0]!, amount: { read: true, amount: 2990, unit: "kcal", definition: "A test." } };
    const butterWith = (gives: unknown[]): SupplyCatalog => ({ ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.id === butter.id ? ({ ...butter, gives } as unknown as SupplyProduct) : each)) });
    expect(errors(butterWith([half, null]))).toEqual(["supplies-amount"]);
    // A field that is not there, or a record in place of a list, has a plain text in the message.
    expect(checkSupplies(raw({ shelf: undefined })).find((finding) => finding.code === "supplies-shelf")?.message).toContain("is not there.");
    expect(checkSupplies(raw({ gives: {} })).find((finding) => finding.code === "supplies-resource")?.message).toContain("is a record.");
    expect(checkSupplies(raw({ gives: [{ amount: null }] })).find((finding) => finding.code === "supplies-amount")?.message).toContain("A gift of an unknown resource");
    expect(checkSupplies(raw({ size: null })).find((finding) => finding.code === "supplies-amount")?.message).toContain("The field size of the product food.rice-white-1kg is null.");
  });
});

describe("the cook profile of a dry food", () => {
  const oats = SUPPLY_CATALOG.products.find((product) => product.id === "food.oats-1kg")!;
  /** The reference catalog with the oats on the resource of the rice. */
  const shared = { ...SUPPLY_CATALOG, products: SUPPLY_CATALOG.products.map((each) => (each.id === oats.id ? { ...oats, gives: rice.gives } : each)) };

  it("gives each dry food of the reference catalog its own resource", () => {
    const resources = new Map(SUPPLY_CATALOG.resources.map((resource) => [resource.code, resource]));
    const dry = SUPPLY_CATALOG.products.flatMap((product) =>
      product.gives.filter((gift) => resources.get(gift.resource)?.kind === "food" && convertible(resources.get(gift.resource)!.unit, "kg")).map((gift) => gift.resource),
    );
    expect(new Set(dry).size).toBe(dry.length);
    expect(errors(SUPPLY_CATALOG)).not.toContain("supplies-cook-profile");
  });

  it("refuses two dry foods of one resource with a different cook water, cook time or food energy", () => {
    // The energy of the oats is also not the food energy of the rice resource.
    expect(errors(shared)).toEqual(["supplies-cook-profile", "supplies-food-energy"]);
    const finding = checkSupplies(shared).find((each) => each.code === "supplies-cook-profile")!;
    expect(finding.id).toBe(oats.id);
    expect(finding.message).toContain(`gives the dry food food.rice-white-dry, as ${rice.id} does`);
    expect(finding.message).toContain("cook water, cook time (low), cook time (high), food energy");
  });

  it("accepts a second product of one dry food with the same profile for each kg, also in a different size", () => {
    const twoKg: SupplyProduct = {
      ...plainRice,
      id: "food.rice-white-2kg",
      gives: [{ resource: "food.rice-white-dry", amount: { read: true, amount: 2, unit: "kg", definition: "The product is 2 kg of dry rice." } }],
      energy: { read: true, amount: 7300, unit: "kcal", fact: "fdc.rice-white" },
    };
    const catalog = { ...SUPPLY_CATALOG, products: [...SUPPLY_CATALOG.products, twoKg] };
    expect(errors(catalog)).not.toContain("supplies-cook-profile");
  });

  it("refuses a product of the same dry food with no cook facts: a value with a read and a value with no read differ", () => {
    const catalog = { ...SUPPLY_CATALOG, products: [...SUPPLY_CATALOG.products, { ...plainRice, id: "food.rice-white-bare", cook: undefined }] };
    expect(checkSupplies(catalog).find((each) => each.code === "supplies-cook-profile")?.message).toContain("a different cook water, cook time (low), cook time (high).");
  });

  it("does not compare a food in a unit of energy, which has no cook", () => {
    const foods = SUPPLY_CATALOG.products.filter((product) => product.gives.some((gift) => gift.resource === "food.no-cook"));
    expect(foods.length).toBeGreaterThan(1);
    expect(errors(SUPPLY_CATALOG)).toEqual([]);
  });
});

/** This function gives an in-stock offer of the power bank with free shipping. */
const bankOffer = (price: number): Observation => ({
  offer: {
    id: "example:1",
    source: "example",
    sourceId: "1",
    title: "A power bank",
    seller: {},
    condition: "new",
    format: "fixed-price",
    gtins: [],
    partNumbers: [{ brand: "Anker", partNumber: "A1289" }],
    specs: [],
  },
  reading: { offerId: "example:1", at: "2026-11-15T02:00:00Z", price: { value: price, unit: "USD" }, shipping: { kind: "free" }, availability: "in-stock" },
});

describe("supplyCandidates", () => {
  const max = (counts: Readonly<Record<string, number>>) => (product: SupplyProduct) => counts[product.id] ?? 0;

  it("prices a product from its live offer, then from its average price, and keeps each other product unpriced", () => {
    const result = supplyCandidates(SUPPLY_CATALOG, [bankOffer(99)], {
      currency: "USD",
      max: max({ "power.anker-737": 1, "food.rice-white-1kg": 20, "water.jug-1gal": 8, "food.oats-1kg": 2 }),
      averages: [ricePrice("2026-10", 1.101)],
    });
    expect(result.currency).toBe("USD");
    expect(result.candidates.map(({ product, basis, max: count, quote }) => ({ product, basis, count, quote }))).toEqual([
      { product: "food.rice-white-1kg", basis: "average", count: 20, quote: "bls-ap:APU0000701312:2026-10" },
      { product: "power.anker-737", basis: "offer", count: 1, quote: "example:1" },
    ]);
    expect(result.candidates[0]!.price).toBeCloseTo(1.101 / 0.45359237, 10);
    expect(result.candidates[1]!.price).toBe(99);
    expect(result.unpriced).toHaveLength(SUPPLY_CATALOG.products.length - 2);
    const why = (product: string) => result.unpriced.find((item) => item.product === product)?.why;
    expect(why("water.jug-1gal")).toBe("The catalog gives no part for the offers of this product. The catalog gives no series of average prices for this product.");
    expect(why("food.oats-1kg")).toContain("no series of oats");
  });

  it("gives each product a no read, not 0, with no offer and no average price, and a max of 0 buys no unit", () => {
    const result = supplyCandidates(SUPPLY_CATALOG, [], { currency: "USD", max: max({ "food.rice-white-1kg": 1 }) });
    expect(result.candidates).toEqual([]);
    expect(result.unpriced.map((item) => item.product)).toEqual(SUPPLY_CATALOG.products.map((product) => product.id));
    expect(result.unpriced[2]!.why).toContain("The prices have no average price of the series APU0000701312");
    const none = supplyCandidates(SUPPLY_CATALOG, [bankOffer(99)], { currency: "USD", max: max({}) });
    expect(none.candidates).toMatchObject([{ product: "power.anker-737", max: 0, basis: "offer" }]);
  });

  it("keeps an average price in another currency unpriced, and refuses a max that is not a whole number", () => {
    const result = supplyCandidates(SUPPLY_CATALOG, [], { currency: "EUR", max: max({ "food.rice-white-1kg": 1 }), averages: [ricePrice("2026-10", 1.101)] });
    expect(result.candidates).toEqual([]);
    expect(result.unpriced.find((item) => item.product === "food.rice-white-1kg")?.why).toContain("is in USD, not in EUR");
    expect(() => supplyCandidates(SUPPLY_CATALOG, [], { currency: "USD", max: () => 1.5 })).toThrow(RangeError);
  });
});
