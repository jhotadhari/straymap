# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/)
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- The maps of OpenAndroMaps, world maps and the Elevate theme can be downloaded
  in the app. A broken download can be continued. The page "Downloads" on the
  page "Maps" shows what is running and installed. The first
  map can bring the Elevate theme along. The theme Alti can be downloaded too.
- Elevation files can be downloaded for a map, for all maps or for the visible
  area, with the number of tiles and their size shown before. At most 500 tiles at
  once.
- A page "Online access" in the settings lists what goes online, and has the
  switch "Never go online". PRIVACY.md has the same list.
- More source options for layer `online-raster-xyz`: EOX Sentinel-2 cloudless
  2016 (world), and aerial photos of the USGS (US), IGN (France), PNOA (Spain),
  basemap.at (Austria), SWISSIMAGE (Switzerland) and PDOK (Netherlands). The
  national ones show only a part of the world, so the hint "no map covers the
  whole world" still appears for them. Picking a source sets the layer's max
  zoom to the highest level the provider has (USGS 16, EOX 14, IGN and PNOA 19).
- For developers: a test build (Gradle property `straymapTestCommands`) takes
  commands from the computer, to move the camera and play camera flights, open
  pages and drawers, and read the app's state. A normal build doesn't contain
  this.
- 3D terrain: the map shows mountains and valleys. The heights can be drawn up
  to three times as high. Needs elevation files. Buildings are not shown in 3D
  then.
- Projection: zoomed far out the map becomes a globe, or stays flat with
  Mercator.
- The map can be tilted and rotated with two fingers. An arrow shows how it
  lies, and leads back to the view from above with north up.
- When a start with terrain or globe fails or the memory runs low, both stay
  off until the next start.
- All of this is switched on, and has its own settings on the page "Maps".
- In the tilted map the cursor lies flat on the ground. With a setting of the
  cursor it stands upright, or follows the shape of the ground. The lines from
  the cursor when measuring and to the own position follow the ground, and are
  faint behind mountains.
- A hint in the settings when no map covers the whole world for the globe, and
  a warning icon when no elevation files are chosen.
- BaseMap: background map memory pruning — while the app is backgrounded
  the map's in-memory tile caches are pruned to a viewport-sized budget
  (immediately without a recording; after a configurable timeout while
  recording), and cleared when Android reports low memory. Makes it less
  likely that Android destroys the hidden activity (`low-mem`), which used
  to restart the app after long screen-off periods while the recording kept
  running. On-disk caches are untouched. Settings in Maps, Memory in the
  background (on/off + timeout, default 3 min).
- Lines: per-line slope color ramp assignment — the map context menu
  color picker and the selected-lines list color column offer toggling a
  slope color ramp (single lines only, requires elevation data).
- Screen readers: buttons that only have an icon have a name, in all languages.
- Drawers: the handle of the routes is purple while a route is on the map, the
  one of route planning while a route is being planned.

### Changed

- Stopping route planning asks what to do with the route: keep it on the map,
  keep it but remove it from the map, or delete it forever. A route with fewer
  than two waypoints is deleted without asking.
- Settings: the page "Maps" has everything about the map, with headings. The
  cursor and the elevation files moved there from "General". "Mapsforge General
  Settings" is now "Size of lines, text and symbols" and "Memory in the
  background".
- The buttons at the sides of the map have a light edge, to be visible in front
  of dark maps.
- File pickers and the database list read the folders again when they are
  opened, so new files are listed without restarting the app.
- The info of the "Theme" row has the links to download themes.
- Buttons and color swatches react to touches a little beside them, so they are
  easier to hit. They look the same as before.
- Settings: long labels can take more room.
- Lines: with thousands of lines on the map, the app reacts faster, and lines show
  up sooner when the map is moved.
- Tags browser: the icons in the rows are as large as in the routes browser.
- Texts: what the app stores is called a route everywhere, "track" is only used
  for the contents of files. "Track recording" is now "Route recording". Labels
  are no longer written with capitals in every word.
- Settings: the sections of a page have larger headings and a line between them.
- Chart: the axis colors are called "Left axis color" and "Right axis color".

### Removed

- Online map sources: the Google and Esri sources are gone. A layer that still
  has one of their addresses keeps it and shows as "custom".

### Fixed

- Side drawers on narrow screens: after the start the closed drawers counted as
  open, so the first press on back did nothing and their handles were partly off
  the screen.
- Import: a file that can't be read no longer makes the files after it in the
  folder fail. Only that file is reported.
- Route planning: the busy indicator no longer stays on when route planning is
  stopped while the route is being calculated.
- Texts: the help about opening a route in route planning no longer promises
  turn-by-turn navigation, which the app doesn't have.
- Tags: the button in the dialog of a tag that lists its routes was always
  disabled. The tag "recorded" has a note like the other system tags.
- Statistics of several routes: the average speed was too high when only some of
  them had times.
- Routes browser: the dialog of a route knows whether the route was just put on
  the map. Closing the browser no longer undoes what was changed in the dialog.
- The question about many routes on the map: its text is in line with the
  heading, and each button has its own row.
- The app needed more and more memory when routes were listed or changed, up to
  several GB with thousands of routes.
- After Android created the app's screen again while the app kept running,
  routing and lines got no elevation and freeing map memory in the background
  did nothing, until a restart. GNSS without a recording could stop, and some
  error messages were not shown.
- Lines: a line colored by slope has the line width from the settings, like lines
  with one color. It was always 6.
- Recording: continuing right after a pause no longer stops the recording in the
  background. The rest of the track was missing then.
- Dashboard: after an update from 0.5.1, the widget for recording statistics is
  replaced by the new widget for the same value. It just disappeared.
- Database: deleting a line also deletes its recorded points and its links to
  tags, so tags no longer count deleted lines. Old leftovers are removed once.
- Recording: the statistics load faster when there are many recorded tracks.
- Route planning: stopping it no longer deletes the route's line when only the
  first two waypoints are at the same spot.
- Battery: the app no longer wakes up with every refresh of the screen while it
  is in the background.
- Settings: a folder with elevation files that is missing for a while, for
  example on a memory card, is no longer forgotten when its setting is opened.
- Cursor: the map can be dragged and pressed right at the cursor. Before, its
  icon caught the touch.
- Database: when saving fails halfway, nothing is changed. Before, the
  part that had already been written stayed.
- Very large routes: the parts a route is split into join without a gap. Each
  part starts where the part before ends, so their distances add up to the
  whole. Routes that were already split stay as they are.
- Recording: a very long recording goes on in a new route when its route
  reaches 30,000 points, without a break. The new route starts where the one
  before ends, takes over its tags, colour and slope colouring, and is named
  after it with "(2)", "(3)" and so on. The recording statistics keep counting.
- Lines, routing: very long lines no longer crash the app. Lines with more
  than 30,000 points are split into several, planned routes are
  simplified instead.
- Routing: on app start, resume processing now waits until the map/DEM is
  ready, so segments keep their altitude data instead of starting at 0.
- Lang: first launch now resolves the system setting to the device
  locale instead of always starting in English.
- Drawers: three-section drawer control (left / right / available)
  with drag & drop reordering; the settings handle is now a placeable
  drawer panel.
- Settings: side controls for the maps drawer panel and the settings
  handle — shown on the left, on the right, or not at all.
- Settings: the line above "Database" was missing in the list of pages.
- Settings: "Cursor", "Zoom" and the names of the cache directories were always
  in English.

## [0.5.1] - 2026-10-25

### Fixed

- CI: raise Gradle daemon heap/metaspace (4g/1g) and log stacktraces in
  release builds — fixes intermittent `:app:packageRelease` failures on
  the release pipeline.

## [0.5.0] - 2026-10-25

### Added

- Chart: thin tick-aligned background grid lines.
- Lines: generic per-line color-ramp infrastructure — ramp lines render
  via LayerPathColorRamp and show a slope-ramp legend in the
  selected-lines list color column.

### Fixed

- Map presses during drawer interactions: long presses on drawer handles
  and open/close drags (side and bottom) no longer open the map context
  menu, and a long press on the map no longer closes the side drawers.

## [0.5.0-beta.1] - 2026-10-25

### Added

- Chart: "Animate follow" toggle — the smooth follow animation can be turned off globally (default on).
- Routing: route-editing actions in the route planning drawer — cut a
  segment under the map center, move a waypoint (move/drag/drop), delete
  the waypoint at the center, and discard a move. Cutting a segment grabs
  the new waypoint and switches the affected segments to fallback lines
  that follow the map center until the point is dropped (moving an
  existing waypoint does the same).
- Map context menu: long-press menus at the press position with per-source
  actions — routing (drop/discard a moving waypoint, move/delete a
  waypoint, cut a segment, append a routing point on the empty map),
  selected lines (route details, fly to, change color, remove from map),
  and general map actions — divided by source. Tap resolution is
  screen-distance based (30 dp, zoom-aware) via the map library's new hit
  aggregation.
- Selected lines list: the color bar of a row widens (animated) while the
  map center is over that line — point-to-segment screen distance (4 dp),
  multiple overlapping lines highlight at once.
- Map context menu: "Share position" modal — coordinates in the user's
  configured format plus plain decimal coordinates, and map links
  (OpenStreetMap, OpenTopoMap, Google Maps, Organic Maps, OsmAnd, geo
  URI) with per-row copy/share buttons; links carry the live map zoom.

### Changed

- Chart: follow modes animate smoothly — the viewport translation glides via UI-thread animation (no per-frame re-renders) instead of jumping on every map event.
- Chart: "Follow map" toggle becomes a three-way follow mode — Off, Follow map, Follow center.
- Upgrade `react-native-mapsforge-vtm` to `0.10.0` (map-level tap/long-press
  hit aggregation, marker event positions, marker hit-test fix) and
  `react-native-mapsforge-vtm-ext-path-color-ramp` to `0.3.0` (gesture
  support on `LayerPathColorRamp`).
- About Credits: add missing `react-native-markdown-display` entry to all
  translations (en/de/es/pt), matching the README utilities list.

### Fixed

- Startup crash caused by a map remount race: `App` treated the
  `useSettingsInitialized` boolean array as a single truthy flag, so the map
  rendered before all feature settings were restored — the late
  `mapsforgeGeneral` restore then re-created the map view and hit a
  destroyed-fragment race in the map library. The app now waits for every
  feature to report initialized, and `AppView` skips the map re-creation
  when the scales are value-unchanged.
- `@react-native-community/blur` threw a `NullPointerException` when a
  `BlurView` was created while the React context had no current activity
  (e.g. the no-layers hint modal at startup on the new architecture) —
  patched to skip the blur setup in that case instead of crashing.
- Mapsforge labels were rendered below map overlays; they now draw above
  lines and routes, below waypoint markers.
- Disabled popover-menu actions were still rendered as tappable — the
  generic `MenuControl` now greys out disabled options (background, text
  and icon), so cut/move/delete routing actions visibly reflect when no
  segment or waypoint is under the map center.
- Safe areas: on Android 15+ the app runs edge-to-edge, so the status and
  navigation bars overlapped app controls (top app bar, bottom drawer,
  dashboards, corner buttons, modals, toasts). All chrome now respects the
  system insets via `react-native-safe-area-context`.

## [0.4.0] - 2026-09-30

### Added

- BRouter routing: custom `.brf` profile support via a merged Profile picker —
  built-in profiles (car, bicycle, foot) plus custom profile files from the
  new `brouterProfiles` app directory (SAF file picker, links to official and
  community profile sources).
- Bottom drawer — new bottom drawer panel system with a morphing grab-line
  handle (dots indicator) hosting per-route panels.
- Route chart panel — interactive elevation/slope charts for routes and
  selected lines, with follow-map viewport sync, color ramps, and per-chart
  settings.
- Standalone fullscreen chart UiItem — one line per chart, independent from
  the bottom drawer charts.
- Drawer charts are tied to the map: only addable for lines on the map,
  removed when the line leaves the map.

### Changed

- Upgrade `react-native-mapsforge-vtm` from `0.8.3` to `0.9.1` — scene-based
  layer ordering, batched `updateLayers` API, and zombie-entry fixes.

### Fixed

- Drawers: obsolete drawer keys persisted by older versions (`searchPlace`,
  `brouter`, `position`, `waypoints`) are now filtered out when restoring
  drawer settings, so stale panels no longer linger in the side drawers.
- Lines and Tags tables: prevent FlashList "Maximum update depth exceeded"
  crash by always using fixed 50px rows, deferring row-state resets one
  frame, and wrapping each table list in an error boundary.
- Lines table: fix unresponsive stats/tags filters — restored the
  numeric/tags column-type mappings lost in a refactor; the add-filter
  picker now only lists filterable columns (ID excluded).
- Straight-line routing: inherited profiles now keep their interval points
  (full chart profile and slope colors restored).
- Straight-line routing: hardened DEM enrichment; interval stored in meters,
  shown in the user's distance unit.

## [0.3.5] - 2026-08-09

### Fixed

- Regenerate `react-native-sortables` patch for v1.10.0 (was 1.9.4).

## [0.3.4] - 2026-08-09

### Changed

- Upgrade `react-native-mapsforge-vtm` from `0.8.1` to `0.8.3`. Layer-order hardening: fixes z-order drift where shared `VectorLayer` paths could render behind raster tile layers due to incorrect indexing in the LIS-based `reorderMinimalMoves` algorithm.

## [0.3.3] - 2026-08-08

### Changed

- Upgrade `react-native-mapsforge-vtm` from `0.8.0` to `0.8.1`. Fixes the
  `strip-vtm-classes.gradle` script that resolves DEX duplicate-class errors
  on CI (fresh Gradle cache) when the extension's shadowed `LineBucket`/
  `RenderBuckets` classes collide with the vtm JAR's copies.
- Upgrade `react-native-mapsforge-vtm-ext-path-color-ramp` from `0.1.0` to
  `0.1.1`.

## [0.3.2] - 2026-08-08

### Fixed

- CI release workflow: commit icon build output so Metro can resolve glyph maps.

## [0.3.1] - 2026-08-08

### Fixed

- CI release workflow: bump Node.js from 22 to 24 for engine compatibility.
- Release config: set `github.attachment` to `false` so CI handles artifact uploads.

## [0.3.0] - 2026-08-08

Complete rewrite with no backwards compatibility to previous versions.  The app has been rebuilt around a spatial SQLite database and a Redux store with substantial performance improvements across the board, a new side-drawer panel system, and a new customizable dashboard.  New capabilities include BRouter offline routing, full line management with tags, and Lines and Tags data browsers.

### Added

- Feature-based plugin architecture — 14 production features each contributing UI items, drawer panels, dashboard widgets, map components, and app overlays via a shared `AppFeature` contract and priority-sorted `FeatureRegistry`.
- Redux Toolkit with 16 slices and a custom listener middleware for side-effect-driven persistence, state reactions, and cross-feature coordination.
- Spatial SQLite database layer with drizzle-orm, op-sqlite, and libspatialite — LINESTRINGZ/POINTZ geometry columns (SRID 4326), R*Tree spatial indexes, React Query caching (`staleTime: Infinity`), drizzle-kit migrations, and dynamic database path configuration.
- Centralized database error handling with `withDbErrorHandling` wrapper — try/catch + error toast + log across all DB actions.
- Line management — full CRUD for geographic lines with tags (many-to-many, cascade deletes), per-line colours, multi-column filtering, bulk actions, batch export to GPX/KML/GeoJSON, system-protected tags, and data-table browsers.
- BRouter offline routing — waypoint-based via `react-native-brouter` with per-point profile inheritance, segment-change optimization, DEM-based elevation enrichment, slope colour-ramp visualization, and route persistence across restarts.
- GPX/KML/GeoJSON import — multi-step wizard with single-file and batch-directory modes, date extraction from 18 preset filename patterns, title and tag extraction via regex, overwrite handling (create/skip/replace), dry-run preview, and background processing via foreground service.
- Shared foreground service — native `BackgroundTaskService` with thread-safe task registry, progress notifications, and auto-stop when idle.
- Side drawers — left/right panels with reanimated gesture handling, sortable drag-and-drop ordering, and programmatic expand/collapse.
- `BidirectionalScrollHost` — custom Fabric native view for simultaneous horizontal drawer drag and vertical list scrolling with native fling handling.
- Dashboard — configurable widget grid with drag-to-reorder editing, per-widget visibility/font/size/unit controls, and widgets for coordinates, altitude, and zoom level.
- Cache manager — lists all tile caches with sizes, per-layer associations, individual deletion, and sweep-all-unused action.
- App updater — version comparison on app start with plugin-style migration callbacks, downgrade detection, and splash-screen progress.
- Generic component library — controls (numeric, toggle, file-picker, colour, date-time), info-label wrappers, primitives (buttons, icons, badges, links), and layout wrappers (keyboard-avoiding modals, menus, lists).
- User-configurable date/time display format via Day.js singleton with locale bundles for all 4 languages.
- Native Android splash screen with dark/light theme variants and custom font title.
- Custom icon font with automated build pipeline (`yarn buildIcons`) plus third-party `font-gis` icon set.
- `yarn sortI18n` script keeping translation key order in sync across all languages.
- `yarn organizeImports` script sorting TypeScript imports into external/internal blocks.
- GitHub Actions CI/CD — builds APK+AAB on `v*` tags, signs with keystore secrets, attaches artefacts to the GitHub release.
- Release automation via `yarn publish` — bumps versions, generates semver-based `versionCode`, releases the changelog, creates GitHub release, merges to main/development.
- `PRIVACY.md` — permission disclosures, GDPR rights, data storage description, and contact info.

### Changed

- Architecture — restructured from flat component tree to self-contained feature modules, each with its own Redux slice, selectors, i18n, and extension-point registration.
- State management — introduced Redux Toolkit with 16 slices and listener middleware for side-effect coordination.
- Map rendering — migrated to `react-native-mapsforge-vtm` 0.8.0 with `useMapPosition()` Reanimated hook for 60fps coordinate reads at zero bridge cost, native GNSS filter on `MapContainer`, and DEM-based elevation enrichment.
- i18n — expanded to 4 languages (en, de, es, pt) with per-feature translation files.
- Performance — comprehensive `React.memo`/`useCallback`/`useMemo` sweep across all components. Per-line colour paint objects shared by reference (≤11 total). `BidirectionalScrollHost` native fling handling. `TextInputNativeMultiline` zero-layout-cycle auto-resize.
- UI — settings panels and modals rebuilt on the generic component library with `ModalWrapper` keyboard-avoidance and blur backdrop. Paper `Button` styling standardized via `useButtonProps` composable.
- Layers and profiles — sortable drag-and-drop lists with temp/commit editing to avoid map re-creation on every keystroke.
- Database — React Query `staleTime: Infinity` (no auto-refetch, only manual invalidation after writes). `withDbTransaction` for atomic multi-statement writes.
- Date/time — pre-configured Day.js singleton with user-configurable display format applied globally. Never bare `dayjs` imports.
- Android permissions — added foreground-service, location, and notification permissions; storage permissions capped at SDK 28.
- Build — `targetSdkVersion`/`compileSdkVersion` bumped from 34 to 36. `metro.config.js` transforms `.md`/`.sql` files. `babel-plugin-inline-import` for SQL. `drizzle.config.ts` auto-discovers schema files.
- Logging — centralized error handling with toast notifications, no bare `console` calls anywhere.

## [0.2.1] - 2025-04-06

### Changed

- Changed font: Use system font for normal text.

### Fixed

- Fix app doesn't start up on very first start of the app.
- Fix overlapping list items About page.
- Fix Dashboard out of viewport on some devices.
- Fix CacheManager: doesn't fetch directories on first expand.
- Fix *Edit mapsforge profile*: Cache renderStyles so they don't have to be parsed every time the Modal opens.

## [0.2.0] - 2025-04-05

In love with mountains.

### Changed

- Update `react-native-mapsforge-vtm` dependency, that uses `com.github.mapsforge.vtm` version `0.25.0` and all the new fancy hillshading features.
    - Hillshading is now much faster, stable and the generated tiles are more accurate.
    - Implemented all the new *Clear Asymmetry* shading algorithms that came with this update.
- Change the cache filename for `hillshading` layer: That makes previous caches obsolete.
- Elevation data can now be interpolated. And reading the DEMs is now multithreaded, better performance and doesn't block the UI.
- Change *Digital Elevation Model* Control
    - Move it to *General Settings*
    - Add settings for *Interpolate Elevation* and *DEM in Memory*
- Add `CacheManager`: Displays all cache directories, their sizes and allows to delete them.
- DashboardControl *Map Center Altitude*: Add warning if *Digital Elevation Model* is unset.
- Add more info texts.

### Removed

- Remove built in mapsforge themes `MOTORIDER_DARK` and `OSMAGRAY`. Because they are not existing anymore in latest version of `com.github.mapsforge.vtm`.

### Fixed

- Fix some weird zoom changes when the app is storing the current map position.
- Fix Unhandled SoftException com.facebook.react.bridge.ReactNoCrashSoftException
- Fix possible NullPointerException on non existing externalCacheDir
- Small UI fixes: Some buttons or options-drop-down where out viewport.

## [0.1.0] - 2025-03-26

### Added

- Add Opacity setting for map layer `online-raster-xyz`.
- Add *Mapsforge General Settings* to *Settings / Maps*. To control `lineScale`, `textScale` and `symbolScale` of all mapsforge layers. Changes require a restart of the app.
- Added new mapsforge-profile settings, whether to show buildings and labels or not.
- Add some debug/commit information to *About* page in app debug mode.
- Update routine on app start. Compares current version with last installed version and maybe run several updates until the settings structure meets the structure of the current version.
- More source options for layer `online-raster-xyz`:
    - *Esri World StreetMap*
    - *Esri World TopoMap*
    - *Esri World GrayCanvas*
    - *Esri World Terrain*
    - *Esri World ShadedRelief*
    - *Esri World Physical*
    - *Esri Ocean Basemap*
    - *Esri NatGeo World Map*
    - *Google Hybrid*
    - *Google Satellite*
    - Rename *Google Maps* to *Google Road*

### Changed

- Each cache has its own directory now. Makes it easier to control the size and clear each cache individually. The old cache directory and files are obsolete now.
- Option to select the cache base-directory for each layer that supports caching. Options include the internal cache directory and the external directories.
- Some info texts and added more external download links.

### Fixed

- File picker controls should search recursive in nested directories.
- Save map position and zoom level every half minute.

## [0.0.2] - 2025-03-19

Basic app structure and map viewer functionality.

### Added

- Logo and design with multiple themes.
- Multilingual.
- Map viewer with different layers that can be stacked on top of each other.
- Layers: `online-raster-xyz`, `mapsforge`, `raster-MBtiles`, `hillshading`.
- Dashboard with different elements.
- Topbar with breadcrumbs and a menu.
- Structure for settings and some settings pages.

[Unreleased]: https://github.com/jhotadhari/straymap/compare/v0.5.1...HEAD
[0.5.1]: https://github.com/jhotadhari/straymap/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/jhotadhari/straymap/compare/v0.5.0-beta.1...v0.5.0
[0.5.0-beta.1]: https://github.com/jhotadhari/straymap/compare/v0.4.0...v0.5.0-beta.1
[0.4.0]: https://github.com/jhotadhari/straymap/compare/v0.3.5...v0.4.0
[0.3.5]: https://github.com/jhotadhari/straymap/compare/v0.3.4...v0.3.5
[0.3.4]: https://github.com/jhotadhari/straymap/compare/v0.3.3...v0.3.4
[0.3.3]: https://github.com/jhotadhari/straymap/compare/v0.3.2...v0.3.3
[0.3.2]: https://github.com/jhotadhari/straymap/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/jhotadhari/straymap/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/jhotadhari/straymap/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/jhotadhari/straymap/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/jhotadhari/straymap/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/jhotadhari/straymap/compare/v0.0.2...v0.1.0
[0.0.2]: https://github.com/jhotadhari/straymap/releases/tag/v0.0.2
