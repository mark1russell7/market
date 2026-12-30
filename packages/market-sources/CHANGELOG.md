# @mark1russell7/market-sources

## 0.7.4

### Patch Changes

- Release the files that the current dependencies build. The shipped files differed from npm at the same version, and no code of the package changed (a dependency or tool update).
- Updated dependencies
  - @mark1russell7/market@0.12.10

## 0.7.3

### Patch Changes

- 512f373: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.

## 0.7.2

### Patch Changes

- Updated dependencies [391f375]
  - @mark1russell7/market@0.12.9

## 0.7.1

### Patch Changes

- Updated dependencies [c7f14f7]
  - @mark1russell7/market@0.12.8

## 0.7.0

### Minor Changes

- e94e86b: The package uses `polite-crawler` 0.8. Each request of a client is now a span of the kind `CLIENT`, with no query in its URL. Give the clients a scheduler of `polite-crawler` 0.8.

## 0.6.18

### Patch Changes

- Updated dependencies [b7775e2]
  - @mark1russell7/market@0.12.7

## 0.6.17

### Patch Changes

- Updated dependencies [a72c1aa]
  - @mark1russell7/market@0.12.6

## 0.6.16

### Patch Changes

- Updated dependencies [bd1cacc]
  - @mark1russell7/market@0.12.5

## 0.6.15

### Patch Changes

- Updated dependencies [db643ec]
  - @mark1russell7/market@0.12.4

## 0.6.14

### Patch Changes

- bcdd06e: Break the import cycles of the three data files. The source types of `azure-regions-data.ts`, `azure-sizes-data.ts` and `region-points-data.ts` move to the leaf modules `azure-regions-types.ts`, `azure-sizes-types.ts` and `region-points-types.ts`. The old modules export the same names again, so the public API does not change.

## 0.6.13

### Patch Changes

- Updated dependencies [c9fb327]
  - @mark1russell7/market@0.12.3

## 0.6.12

### Patch Changes

- Updated dependencies [3a991a4]
  - @mark1russell7/market@0.12.2

## 0.6.11

### Patch Changes

- Updated dependencies [0a04429]
  - @mark1russell7/market@0.12.1
