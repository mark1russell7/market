---
"@mark1russell7/market-sources": patch
---

Break the import cycles of the three data files. The source types of `azure-regions-data.ts`, `azure-sizes-data.ts` and `region-points-data.ts` move to the leaf modules `azure-regions-types.ts`, `azure-sizes-types.ts` and `region-points-types.ts`. The old modules export the same names again, so the public API does not change.
