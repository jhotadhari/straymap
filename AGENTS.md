# AGENTS.md

This file provides guidance to OpenCode when working with code in this repository.

## Project

Straymap is an offline Android mapping app for cyclists/hikers, built with React Native around `react-native-mapsforge-vtm` (a fork of mapsforge/vtm, also maintained by this author). Privacy-first: no trackers, data stays on the device. What goes online is listed in `PRIVACY.md` (see _Online access_).

## Commands

```bash
yarn start          # Metro bundler (run from project root)
yarn android         # Build & run on connected device/emulator (run in a second terminal while Metro is running)
yarn typecheck       # tsc, no emit
yarn lint            # eslint .
yarn test            # jest
yarn test <pattern>  # run a single test file/suite
yarn format          # prettier . --write
yarn sortI18n        # sort all i18n JSON files (app + per-feature) to match the fallback language's key structure
yarn buildIcons       # regenerate the custom icon font from SVGs in src/assets/icons/
yarn checkPackages   # stop a release with local or mismatched packages
yarn run publish <version> --dry-run   # check a release; without --dry-run it releases (`yarn publish` is Yarn's own command)
```

The pull request base/development branch is `development` (not `main`).

Drizzle (SQLite schema/migrations):
```bash
yarn drizzle-kit generate   # generate a new migration from schema changes (check drizzle.config.ts for invocation details)
```

## Architecture

### Redux store and the "feature" convention

`src/store/store.ts` wires together one reducer per slice in `src/features/`. The features, listed in `src/features/index.ts`: `appearance`, `baseMap`, `bottomDrawer`, `chart`, `dashboard`, `dbLoader`, `dem`, `dirs`, `downloads`, `drawers`, `general`, `gnss`, `import`, `lang`, `lineFollow`, `lines`, `mapContextMenu` (no slice), `measure`, `onlineAccess`, `routing`, `trackRecording`, `ui`, `updater`, `view3d`. `devTools` is disabled (doesn't work in RN). A custom `listenerMiddleware` (`src/store/listenerMiddleware.ts`) is prepended before the serializability check middleware, since listener effects can carry functions — this is the mechanism for side effects like persisting to storage or reacting to other slices' state changes.

Each feature directory follows a consistent shape:

```
<feature>/
  index.ts              — registers extension points (implements AppFeature from src/types.ts)
  slice.ts              — Redux Toolkit slice
  selectors.ts          — state selectors
  types.ts              — feature-specific types
  connectStorage.ts     — persistence via react-native-default-preference
  assets/i18n/          — en/de/es/pt translation JSON
  dashboardWidgets/     — dashboard widget definitions
  drawerPanels/         — drawer panel definitions
  uiItems/              — UiItem components (settings pages, etc. Everything that can be fullscreen rendered by `UiItemComponent`)
  mapComponents/        — components rendered inside MapContainer
  mapCornerComponents/  — components in the bottom right corner of the map
  mapContextMenuSources/ — actions of the menu that a press on the map opens
  appOverlays/          — components rendered as sibling overlays above the map
  components/           — shared/internal components (controls, modals, etc.)
  hooks/                — custom hooks
  db/                   — drizzle schema, actions, query functions
```

The `AppFeature` interface (`src/types.ts`) is the contract each feature exposes to the app shell: `selectInitialized`, `translation` (merged into i18next resources), an optional `initializeFromStorage(store)`, and an optional `onSetDbPath` thunk. Features also contribute to these extension points, all collected by the singleton `FeatureRegistry` and sorted by priority:

| Field(s) | Type | Directory | Rendered |
|---|---|---|---|
| `uiItems` + `settingsPages` | `UiItem[]`, `SettingsPageDescriber[]` | `uiItems/` | Navigation stack pages; only those a `settingsPages` entry links to with its `uiItemKey` appear as rows in the main Settings list |
| `settingsControls` | `SettingsControlFragment[]` | (any) | Settings → Controls page |
| `dashboardWidgets` | `DashboardWidget[]` | `dashboardWidgets/` | Dashboard overlay on map |
| `drawerPanels` | `DrawerPanel[]` | `drawerPanels/` | Side drawers |
| `bottomDrawerItems` | `BottomDrawerItem[]` | (any) | Bottom drawer |
| `mapContextMenuSources` | `MapContextMenuSource[]` | `mapContextMenuSources/` | Menu on a press on the map |
| `mapComponents` | `MapComponentDescriptor[]` | `mapComponents/` | Inside MapContainer |
| `appOverlays` | `AppOverlayDescriptor[]` | `appOverlays/` | Sibling overlays above map |
| `mapCornerComponents` | `MapCornerComponentDescriptor[]` | `mapCornerComponents/` | Bottom right corner of the map |
| `onlineAccess` | `OnlineAccessEntry[]` | `onlineAccess.ts` | Page "Online access" and the table in PRIVACY.md |

A feature can also declare lines and tags it owns (`selectSystemLineIds`, `selectLineColorRamps`, `systemTagLabels`).

The registry builds each of these lists once and shares it: call their getters without `useMemo`, and never change the
result. The getters that take the `state` are not cached; components use the hooks in `src/store/hooks.ts` for them. In
development builds `registerAll` throws on missing or duplicate keys and on settings pages whose `uiItemKey` is no
UiItem of the same feature (`src/features/validateFeatures.ts`, a new extension point has to be added there). Jest
replaces the registry with a stub (`jest.setup.js`); a test that needs the real one calls `jest.unmock`.

`AppThunk<T>` (defined in `src/store/store.ts`) is the standard thunk type across the codebase — use it instead of raw `ThunkAction`.

App init sequence (`src/features/utils.ts: initializeAppState`, invoked once at the bottom of `store.ts`): lang → dbLoader → updater → remaining features, each via their `initializeFromStorage`. `src/components/App.tsx` renders `AppView` only when all features report initialized, the db has migrated, the initial map position is resolved, no update is running and no restart is pending.

### Database layer (drizzle + op-sqlite + libspatialite)

- `drizzle.config.ts` discovers schema files via a glob across `src/features/*/db/schema/`, dialect `sqlite`, driver `expo`; migrations are emitted to `/drizzle/`.
- `src/features/dbLoader/DBConnection.ts` is a singleton wrapping the `@op-engineering/op-sqlite` connection and the drizzle ORM instance. `open(dbPath)` loads the `libspatialite` extension (and `liblinestringheights`, which replaces its leaking ascent/descent functions); `runMigrations()` migrates.
- Per-feature schemas live at `src/features/{lines,routing,trackRecording}/db/schema/schema.ts` and are aggregated in `src/features/dbLoader/schema.ts`. Spatial columns use custom `lineString()`/`point()` column types (geometry stored as LINESTRINGZ/POINTZ, SRID 4326) — see migration `0001_initSpatial.sql` for the libspatialite metadata bootstrap.
- Per-feature DB actions (CRUD via drizzle) live under `src/features/{lines,routing,trackRecording}/db/actions*.ts`.
- **Dynamic db path**: the path is stored in the `dbLoader` slice, persisted via `react-native-default-preference` (`src/features/dbLoader/connectStorage.ts`). Changing it requires a restart of the app. Features that care about the db path implement `onSetDbPath` on their `AppFeature`.

### Native Android bridge

Custom native modules live in `android/app/src/main/java/com/jhotadhari/straymap/`:
- `HelperModule.java` — app directories for JS (internal, external media/file/cache dirs), creating the app's subdirectories (`dem`, `mapfiles`, `databases`, `mapstyles`, `export`, `marker`, `cursor`, `import`, `brouterProfiles`), the window background colour, ending the process.
- `FsModule.java` — filesystem listing/info operations, with extension filtering (`MatchExtensionsPredicate.java`).
- `BackgroundTaskModule.java` + `BackgroundTaskService.kt` — the foreground service.
- `DownloadModule.java` + `download/` — downloads and unpacks files off the JS thread.
- `BackgroundMemoryModule.java` — tells JS when to free the map's memory in the background.
- `BidirectionalScrollHostManager.java` — a native view which scrolls both ways.
- `ReactNativePackage.java` — registers them with React Native.
- `MainActivity.kt` / `MainApplication.kt` — standard RN entry points.

`MemoryProbe.kt` is a field memory-diagnostics probe (added to chase Java-heap
`OutOfMemoryError`s after hours of track recording), started from
`MainApplication.onCreate()` and active in release builds too. On a daemon
`StraymapMemProbe` thread it appends a CSV row every 30 s, plus one per
activity lifecycle / `onTrimMemory` / `onLowMemory` / dump event, to
`/storage/emulated/0/Android/media/com.jhotadhari.straymap/logs/mem-YYYYMMDD.csv`
(falls back to `getExternalFilesDir(null)/logs`). Columns: time, uptime, pid,
event, visible/recording flags, Java used/max/%, native alloc, PSS
(total/java/native/graphics) and thread count. On `OutOfMemoryError` a wrapping
default uncaught exception handler writes `heap-oom-*.hprof` to the same dir,
then delegates to the previous handler. The dump near the heap limit (85 %) is
switched off (`NEARLIMIT_DUMP_ENABLED`): it stops the app for seconds. Heap dumps
are roughly heap-sized (~200+ MB) — delete them after pulling. The probe swallows
all errors and never crashes the app.

### Companion apps & extensions

Cross-app integration follows one model: **all JS lives in straymap; a companion app is
only ever a native (Java/Kotlin) backend** for a feature that needs a heavy side.

- The companion serves data over AIDL; straymap renders it.
- **No executable code ever crosses the app boundary** — neither loading companion JS into
  straymap nor vice versa (Google Play executable-code policy; also avoids Metro-externals
  + ABI locks). No declarative UI-spec tier either: extension UI ships as regular JS
  features inside straymap.
- Access is granted by the user through Android permissions, not by a list of signing
  certificates.
- Binding pattern for consumers: a native module wraps `bindService`; re-bind on
  companion package updates, `linkToDeath` both ways, graceful fallback when the
  companion isn't installed.

### A new activity in the same process

Android can create a new activity while the process lives on. The new React tree can mount before the old one is cleaned
up, so a cleanup must only undo what its own mount set in module state: `useWireMapHandle` unwires its own handle,
`setSurfacePresent` counts the surfaces, `registerErrorToastHandler` returns its own cleanup.

### Map and routing

- `react-native-mapsforge-vtm` (the map rendering library, this author's own package) provides `MapContainer` and related layer/event types; `src/components/AppView.tsx` composes it with drawers, dashboard, and cursor-center UI.
- `react-native-brouter` (npm) does offline routing through the BRouter app. `getCoordsFromRouting` in `src/features/routing/utils.ts` returns the coordinates of a segment, from BRouter or a straight line.
- The `routing`, `lines` and `trackRecording` features are backed by the SQLite/drizzle db.

#### Map position and altitude APIs

- `MapContainer.onMapUpdate` comes on every change of the map position, there is no prop to slow it down. `AppView`
  keeps the latest event in `currentMapEventRef` (`MapContext`). Components poll it with `useMapEventInterval`
  (`src/features/dashboard/hooks/`) every `general.mapUpdateInterval` ms (default 40). That setting is for the polls in
  JavaScript only, the map doesn't get it.
- `useMapPosition()` from `react-native-mapsforge-vtm/reanimated` gives shared values (`centerSv`, `zoomSv`,
  `bearingSv`, `tiltSv`), readable from worklets without bridge crossings:
  ```typescript
  const { centerSv, handleMapUpdate } = useMapPosition();
  <MapContainer onMapUpdate={handleMapUpdate} ...>
  ```
- `useMap().getPosition()` is a round-trip to native, for single reads.
- **Altitude**: the `center` of a `MapEventResponse` is `[lng, lat]`, or `[lng, lat, altitude]` when the elevation
  tile is already in memory. `useMap().getAltitudeAtPosition(lng, lat)` asks for a position; it answers `null` while
  the tile is not loaded, and when there is no folder or file for it. `getAltitudeAtPositionRetry` answers `null` at
  once without data, otherwise it retries up to 10 times. Code outside React gets the map handle from
  `altitudeService` (`src/lib/AltitudeService.ts`).

**DEM directory resolution**: `hgtDirPath` can be set at two levels: a global
default in the `baseMap` slice (`hgtDirPath`), and a per-layer override in each
hillshading layer's options. `LayerRendererHillshading` resolves via
`opts.hgtDirPath ?? appHgtDirPath`, rendering nothing when neither is set.
`HgtSourceRowControl` supports a `fallbackAppHgt` mode that offers a "Use
global" option driven by the store. Altitude and 3D terrain use the global
folder only. `AppView` passes it to `MapContainer` for 3D
(`terrainHgtDirPath`), and for altitude (`hgtDirPath`) while a widget with
`shouldSetHgtDirPath` is in the bottom dashboard (the top one isn't checked), a
recording uses DEM altitude, or routing is active.

#### 3D terrain, globe, tilting and rotating (`view3d`)

- `src/features/view3d/` has the state, the arrow (`CompassButton`) and the controls. The controls are shown on the
  page "Maps" of `baseMap`. Terrain and globe are props of `MapContainer`, set in `AppView`.
- The settings say what the user wants. What is really drawn are `selectIsTerrainShown` and `selectIsGlobeShown`:
  both are off while `isSuspended`, after a failed start or low memory, until the next start.
- **Guarded start** (`connectStorage.ts`): a flag is on disk while the app starts with terrain or globe, and goes when
  the map was shown for 10 s or the app goes to the background. If it is still there, the next start is without them.
- `sessionOverrides` replace settings for this run of the app and are never saved. Read the switches through the
  selectors. Only the test commands set them.
- `tilt` and `bearing` of `MapContainer` are only for a new map (`initialViewRef`). Afterwards the user moves it.
- The projections in JS (`projectLngLatToCenterDpOffset`, the wrapper's Mercator math) don't know heights.
- **Icons in a view that is tilted with the map** are text. They need `renderToHardwareTextureAndroid`, otherwise
  Android's text cache fills until the app freezes, and a `key` from their look, otherwise a change isn't drawn.

### Online access

Everything that goes online is declared in the `onlineAccess.ts` of its feature (only type imports there, a script reads
these files), and checks `selectNeverGoOnline` before it connects. After a change run `yarn onlineAccessTable`, which
writes the table in PRIVACY.md. Nothing goes online in the background: opening a list or starting a download is a user
action.

### Test builds: commands from the computer

The Gradle property `straymapTestCommands` (off by default, debug and release builds) makes a test build:
`./gradlew assembleRelease -PstraymapTestCommands=true`. Its version name ends in `-test`, and `release.config.ts`
stops while the property is set in a `gradle.properties` or the environment. The About page shows the version with
`-test`, too; the updater compares the plain version.

- The code is in `src/testCommands/`. Only `indexTestCommands.js` imports it, which is the JavaScript entry of test
  builds (`react.entryFile` for bundled builds, `BuildConfig.JS_MAIN_MODULE` for Metro). **Nothing else of the app may
  import it**, so a normal bundle doesn't contain it: `yarn checkTestCommands` builds both bundles and checks.
- Commands are links, which only test builds take (`android/app/src/testCommands/AndroidManifest.xml`):
  `adb shell "am start -a android.intent.action.VIEW -d 'straymaptest://state?n=1'"`
- A link pauses the app for a moment. The same link sent as a broadcast doesn't: `TestCommandReceiver`
  (`android/app/src/testCommands/java/`, compiled into test builds only) takes it from senders with the permission
  `DUMP`, which adb has and normal apps don't. It emits the event of `Linking`, so both ways share one handler. While
  React isn't ready it only logs that.
  `adb shell "am broadcast -a com.jhotadhari.straymap.TEST_COMMAND -p com.jhotadhari.straymap --es url 'straymaptest://state?n=1'"`
- Each command is answered in the log with its number `n` (counted by the app if left out), with `command`, `ok`, and
  `error` when `ok` is false: `adb logcat -s ReactNativeJS | grep STRAYMAP-TEST`
- They never write lines, tags, points or settings, and never start or stop a recording. Exceptions: the app saves the
  map position as always, so it starts where a command left the camera, and it saves which panel or tab of a drawer is
  selected. `before` of `open` and `close` is what to put back.
- The app has to be running and its map shown; a command which starts the app is too early.
- A flight pauses GNSS center mode (`gnss.isCenterPaused`, never saved): the setting stays, and what the user chooses
  meanwhile counts. After the flight, and after a `jump`, center mode goes back to the own position after its usual
  delay.

| Command  | Values                                                                                                        | Answer                                                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jump`   | `lng` with `lat`, `zoom`, `bearing`, `tilt`; any of them                                                      |                                                                                                                                                                  |
| `flight` | `name` (`flights.ts`) or `keys` (URL-encoded JSON, see `FlightKey`), `speed`                                  | at the start and at the end                                                                                                                                      |
| `stop`   |                                                                                                               |                                                                                                                                                                  |
| `state`  |                                                                                                               | position, zoom, tilt, bearing, `isFlying`, `isStill`, what of 3D is drawn (`view3d`) and `ui`. Without a map, no position and no `isStill`                       |
| `set`    | `terrain`, `globe`, `tilt`, `rotation`: `on`, `off` or `saved` (back to the setting), for this run of the app | `view3d`                                                                                                                                                         |
| `get`    | `path` in the store, for example `ui.uiItemKeys`; arrays by index                                             | `path`, `value`. Too long for a line of the log: `isCut: true` and `value` as the beginning of the JSON text. See below                                          |
| `wait`   | `timeout` in ms, 20000 if left out, 600000 at most                                                            | `waitedMs` when no task and no database query runs and the map stands still, for two checks in a row. Otherwise an error with `busy`, `isStill` and `isFetching` |
| `open`   | one of `page=<key>`, `drawer=<panel key>`, `bottom=<tab key>`                                                 | `before` and `ui`                                                                                                                                                |
| `close`  | nothing: all pages. Or `drawer=left`, `right`, `bottom`                                                       | `before` and `ui`                                                                                                                                                |

`ui` and `before` are `{ pages, drawers: { left: { selected, isOpen }, right, bottom }, busy, isDialogOpen }`.
`isOpen` says where the drawer is, also while a page hides it. `selected` is `null` when nothing is: no command selects
nothing again, so whoever puts `before` back reports that instead.

- `open page` makes that page the only one. `open drawer` and `open bottom` close all pages first. An unknown key is
  answered with the valid ones, and a panel which is on no side is not moved.
- `open` and `close` which fail after they have started answer with `before` and `ui` too, as part may be done.
- `open` and `close` do nothing while a dialog is open (`isDialogOpen`): it may hold changes which only it knows. Close
  it with the back key or its button. Counted are the dialogs of `ModalWrapper` and the date and time pickers
  (`src/lib/openDialogs.ts`). Not counted are the menus of `react-native-popover-view` and the map's context menu.
  A new kind of dialog has to register there.
- They also do nothing while the maps have unsaved changes, from the page or the drawer panel `maps`.
- Text typed into a field of a page, without a dialog, can still be lost when a command leaves the page or drawer.
- Commands only open and leave pages which were checked (`PAGES` in `src/testCommands/ui.ts`); a test fails when the
  app has a page which is not listed. `chartFullscreen` is not opened, as it needs a line picked in the app. `import`
  stops a running import when it is left, so commands neither open nor leave it.
- The page `maps` saves when it is left. Without changes that writes the settings as they are.
- Otherwise leaving a page which the user opened does what the back button does: for example `linesBrowser` keeps which
  lines the user has put on the map.
- Whether a drawer is open is not in the store: `src/lib/drawerHandles.ts` reaches it from outside of React.
- `wait` needs the app in front: timers rest otherwise, and then its time limit does too.
- `get` hides user info, query and fragment of URLs (`***@`, `?***`, `#***`), as own online maps often have a key
  there. **These stay readable:** a key which is part of a URL's path, a password with a slash in it, a URL without a
  scheme (or with one of more than 21 characters), a percent-encoded URL, and the rest of a query after a space or a
  quote. `NaN`, `Infinity`, functions and `undefined` are answered as the texts `[NaN]`, `[Infinity]`, `[function]`
  and `[undefined]`.
- `state` answers with an error when the map doesn't answer within 5 seconds.
- What `get` reads can be private (positions, lines, keys).

A flight is answered twice, at its start and at its end. The end has `frames`, `longestGapMs` and `durationMs`: those
are frames of the app's JavaScript, not of the map. Whether tiles are loaded is not known; play a flight once before
measuring or recording it.

### i18n

`src/assets/i18n/i18n.ts` configures i18next with `en`/`de`/`es`/`pt` resources, falling back to `en`; `'system'` as a language selection resolves to the device locale. Each feature contributes its own translations via its `AppFeature.translation` export, merged into the i18next resources at init. Run `yarn sortI18n` (`scripts/sortI18n/index.js`) after editing any translation JSON — it keeps every language file's key order in sync with the fallback language, across both `src/assets/i18n/` and each feature's `assets/i18n/`.

### Script infrastructure

See `scripts/AGENTS.md` for an overview. Key scripts:

- `yarn sortI18n` — sort i18n JSON keys to match fallback language
- `yarn buildIcons` — rebuild custom icon font from SVGs in `src/assets/icons/`
- `yarn organizeImports` — organize imports into external/internal blocks

### Publish / release pipeline

Releases are made with [release-kit](https://github.com/jhotadhari/release-kit) (`docs/workflow.md` there), configured
in `release.config.ts`: `yarn run publish <version>`, on a `release/<version>` branch cut from `development`.

- Before it changes anything, it runs `yarn check --integrity` (is `node_modules` up to date), `yarn checkPackages`
  and the typecheck; lint and tests are not part of it.
- It sets the version in `package.json` and `android/app/build.gradle`, releases `[Unreleased]` in `CHANGELOG.md`,
  merges into `main` and `development`, pushes both with the tag `v<version>`, and creates the GitHub release (needs
  `GITHUB_TOKEN`).
- `versionCode` is `major*1M + minor*10K + patch*100`, plus 99 for a release, or for a pre-release 0 (alpha), 33
  (beta) or 66 (rc) and its number.

**CI** (`.github/workflows/release.yml`): on `v*` tags, installs with `--frozen-lockfile`, runs `yarn checkPackages`,
builds APK + AAB and attaches both to the GitHub release. AAB is required for Google Play Store submission. It then
lists the files of outdated releases (`release-kit prune-assets`).

### Signing

`android/app/signing.gradle` picks the key, for debug and release builds alike:

1. The variables `APP_KEYSTORE_PATH`, `APP_KEYSTORE_PASSWORD`, `APP_KEYSTORE_ALIAS` and `APP_KEY_PASSWORD`, as in CI.
2. Otherwise the keystore linked at `~/.config/straymap/straymap.jks`, with alias and passwords from the system keychain
   (libsecret). Set up once with `scripts/android-signing.sh store <keystore>`; `scripts/android-signing.sh check` says
   whether it works, without showing a secret.
3. Without a keystore, debug builds use `debug.keystore` and print a warning, release builds stop.

A build signed with the debug key can't update an app that was signed with the release key. Never uninstall the app to
switch the key: that deletes its data. Agents run neither `store` nor `get`, which prints the passwords, and never open
the keystore.

### Date/time formatting

- **`src/lib/dayjs.ts`** is the pre-configured dayjs singleton used throughout the app — always import from here instead of `import dayjs from 'dayjs'`. It extends `customParseFormat` and registers locale bundles for all `SUPPORTED_LANGUAGES` (`de`, `en`, `es`, `pt`) from `src/assets/i18n/constants.ts`. The `setDayjsLocale(lang)` export is called by `src/features/lang/connectStorage.ts` on every language change so that format tokens like `MMMM` / `dddd` render in the user's language. A dev-mode mismatching check warns when `SUPPORTED_LANGUAGES` and the loaded locale map drift apart.
- Date/time display format is user-configurable via `selectDateTimeFormat` (Redux `general` slice, default `YYYY-MM-DD HH:mm:ss`). Use `dayjs(value).format(dateTimeFormat)` wherever dates are rendered.
- `DateTimePickerControl` (`src/components/generic/controls/`) is the reusable date+time picker: `ButtonHighlight` opens `DatePickerModal`, confirm chains to `TimePickerModal`, combined result returned via `onUpdate`.

### Build/transform quirks

- `metro.config.js` adds a custom transformer for `.md` assets and adds `.sql` to `sourceExts` (paired with `babel-plugin-inline-import` in `babel.config.js` to inline SQL at build time); the reanimated metro wrapper is applied last.
- `babel.config.js`: `react-native-reanimated/plugin` must remain the last plugin in the list.
- `react-native.config.js` links custom font assets from `src/assets/fonts/`, `src/assets/icons/build/`, and the `font-gis` third-party font.
- Prettier is configured with tabs (`tabWidth: 4`), single quotes, and SQL-aware plugins (`prettier-plugin-sql` targets `sqlite` dialect) — run `yarn format` rather than hand-formatting SQL/embedded query strings.

### Git worktrees

Worktrees go to `.claude/worktrees/<name>`, which Git, ESLint, TypeScript, Prettier, Jest and Metro ignore in the main
checkout. The patterns in `jest.config.js` and `metro.config.js` are anchored to the root of the checkout, so tests and
Metro still work inside a worktree. Before `yarn install` in a new one, copy the files listed in `.worktreeinclude` from
the main checkout. Don't copy `node_modules/`, `build/`, `.gradle/` or `.cxx/`: they can hold absolute paths.

### Import feature

`src/features/import/` imports GPX, KML, and GeoJSON files into the local
SQLite database. Full architecture in `src/features/import/AGENTS.md`.

Step flow: `idle → scanning/parsing → configuration → importing → result`.

### React Query `useMutation` pattern

When mutation callbacks need fresh context/Redux values on every render
but `useMutation` should see stable option references, use a ref updated
each render with stable `useCallback` wrappers:

```typescript
const mutationFnRef = useRef<() => Promise<void>>(async () => {});
mutationFnRef.current = async () => { /* fresh scope each render */ };
const onSuccessRef = useRef<(...args: any) => void>(() => {});
onSuccessRef.current = () => { /* fresh scope */ };

const mutation = useMutation({
    mutationFn: useCallback(async () => mutationFnRef.current(), []),
    onSuccess:   useCallback((data, vars, ctx) => onSuccessRef.current(data, vars, ctx), []),
});
```

Inline callbacks in `useMutation` options capture stale closure values
from the render they were created in. When Redux/context state changes
between renders, the callbacks won't see updated values. The ref pattern
ensures callbacks always read fresh state at invocation time. The same
pattern applies to `onMutate`, `onError`, and `onSettled` callbacks.

### Performance conventions

- **`useDirsInfo` array deps**: Pass `navDirs` and `extensions` via
  `useMemo` to prevent the effect from re-firing with new array
  references every render.
- **`Dimensions.get('window')`**: Always wrap in
  `useMemo(() => Dimensions.get('window'), [])` inside component bodies.
  A bare call recomputes on every render.
