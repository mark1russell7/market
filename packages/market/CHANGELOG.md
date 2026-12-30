# @mark1russell7/market

## 0.12.10

### Patch Changes

- Release the files that the current dependencies build. The shipped files differed from npm at the same version, and no code of the package changed (a dependency or tool update).

## 0.12.9

### Patch Changes

- 391f375: The fields of `Settled` and `SellerLocation` have a text each. A tool that is made from the types of the package shows these texts to its user. The behaviour does not change.

## 0.12.8

### Patch Changes

- c7f14f7: The declarations of the build mark each exported name with `export`, because the new version of the build tool prints them so. The API is the same.

## 0.12.7

### Patch Changes

- b7775e2: The new function `locationFromOsm` gives the store record (`SellerLocation`) of an element of OpenStreetMap, from its id, point and tags. The seller is the brand, the kinds come from the `shop` tag, the hours from `opening_hours` (parsed by `@mark1russell7/algebra/opening-hours`) and the address from `addr:*`. Each fact has the source `openstreetmap` (the new constant `OSM_SOURCE`). The new function `parseOsmRef` reads an element as `node/123`.

## 0.12.6

### Patch Changes

- a72c1aa: The new record `SellerLocation` (schema `sellerLocationSchema`) is the store of a seller. It has a place on WGS84 from `@mark1russell7/geo`, with an optional OpenStreetMap element, and the brands and the kinds of items that it carries. Its open hours are a schedule of `@mark1russell7/algebra/clock`. Each fact has its source and the instant of its reading. `locationOpenAt` tells if a store is open at an instant. An offer can name its store with the new optional field `locationId`.

## 0.12.5

### Patch Changes

- bd1cacc: The supply catalog gets the cook water of fresh potatoes and sweet potatoes, from two MyPlate Kitchen recipes. The new cook fact `piece` is the mass of one piece of a food. It converts a cook water for each count of pieces to a rate for each mass, as the bulk mass does for a volume. `cookWater` also takes a resource with cook facts, for example a fresh food of a harvest.

## 0.12.4

### Patch Changes

- db643ec: A cook time can have the field `per`: the mass of the dry food that the time is for. A skillet bread cooks one piece after the other, so its time grows with the mass. The new function `cookTimeMass` gives that mass in `kg`. The gate examines the field, and the cook profile tells a time for a mass from the time of one pot. The white flour has cited cook facts: a flour tortilla in a skillet, with 3/4 cup of water and 8 min for 300 g of flour.

## 0.12.3

### Patch Changes

- c9fb327: The supply catalog has the product `protection.co-alarm`, a carbon monoxide alarm with battery backup, from the Ready.gov page on power outages.

## 0.12.2

### Patch Changes

- 3a991a4: A food resource can have cook facts (`cook`) and a raw use (`raw`), with the gate rules of the cook facts of a product. `eatenRaw(resource)` tells if people eat a food raw. The catalog cites the boil time of fresh potatoes and sweet potatoes, and the raw use of potatoes (eat cooked), carrots and cabbage (eaten raw). The raw use of sweet potatoes is a no read. No source gives the boil water as a volume for each mass, so the fresh foods have no cook water (M2-grow-cook).

## 0.12.1

### Patch Changes

- 0a04429: The package is free of side effects ("sideEffects": false). Thus a browser bundle of the entry `./supplies` has no zod when it uses only the catalog and the food energy. Before, the 1 MB land study bundle had all of zod for one unused import.
