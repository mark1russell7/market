# @mark1russell7/market

## 0.12.1

### Patch Changes

- 0a04429: The package is free of side effects ("sideEffects": false). Thus a browser bundle of the entry `./supplies` has no zod when it uses only the catalog and the food energy. Before, the 1 MB land study bundle had all of zod for one unused import.
