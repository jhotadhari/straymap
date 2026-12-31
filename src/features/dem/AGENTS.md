# DEM

Downloads elevation files (3 arc seconds, one zip per 1° tile) for an area, through the shared `downloads` feature.

- `downloads/tiles.ts`: area to tile names, tiles there and missing, sizes. `target.ts`: the folder.
- `downloads/sources.json`: server and tile sizes, written by `yarn downloadSources dem`. It is large and only needed
  once. The server does not want to be crawled, so the app never reads listings.
- `downloads/mapBounds.ts`: the area of a `.map` file. Needs `getMapFileInfo` of react-native-mapsforge-vtm; without
  it only "For the visible area" is offered.
- `DemDownloadsDone` sets the folder if none is set, and raises `revision`. `useDemDirPath` then gives the map no
  folder for one render, so that it reads the folder again.
- One download has at most 500 missing tiles (`MAX_TILES`).
