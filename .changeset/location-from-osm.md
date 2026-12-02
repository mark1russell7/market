---
"@mark1russell7/market": patch
---

The new function `locationFromOsm` gives the store record (`SellerLocation`) of an element of OpenStreetMap, from its id, point and tags. The seller is the brand, the kinds come from the `shop` tag, the hours from `opening_hours` (parsed by `@mark1russell7/algebra/opening-hours`) and the address from `addr:*`. Each fact has the source `openstreetmap` (the new constant `OSM_SOURCE`). The new function `parseOsmRef` reads an element as `node/123`.
