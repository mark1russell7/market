---
"@mark1russell7/market": patch
---

The new record `SellerLocation` (schema `sellerLocationSchema`) is the store of a seller. It has a place on WGS84 from `@mark1russell7/geo`, with an optional OpenStreetMap element, and the brands and the kinds of items that it carries. Its open hours are a schedule of `@mark1russell7/algebra/clock`. Each fact has its source and the instant of its reading. `locationOpenAt` tells if a store is open at an instant. An offer can name its store with the new optional field `locationId`.
