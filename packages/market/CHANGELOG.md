# @mark1russell7/market

## 0.12.3

### Patch Changes

- c9fb327: The supply catalog has the product `protection.co-alarm`, a carbon monoxide alarm with battery backup, from the Ready.gov page on power outages.

## 0.12.2

### Patch Changes

- 3a991a4: A food resource can have cook facts (`cook`) and a raw use (`raw`), with the gate rules of the cook facts of a product. `eatenRaw(resource)` tells if people eat a food raw. The catalog cites the boil time of fresh potatoes and sweet potatoes, and the raw use of potatoes (eat cooked), carrots and cabbage (eaten raw). The raw use of sweet potatoes is a no read. No source gives the boil water as a volume for each mass, so the fresh foods have no cook water (M2-grow-cook).

## 0.12.1

### Patch Changes

- 0a04429: The package is free of side effects ("sideEffects": false). Thus a browser bundle of the entry `./supplies` has no zod when it uses only the catalog and the food energy. Before, the 1 MB land study bundle had all of zod for one unused import.
