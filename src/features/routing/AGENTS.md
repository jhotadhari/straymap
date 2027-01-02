# Routing feature

Route planning powered by `react-native-brouter` (offline routing engine).
Users create a route, place waypoints on the map, and the brouter engine
computes path segments between consecutive waypoints. The resulting line
geometry is stored in the `lines` table and linked to the route via `line_id`.

## Data model

```
Route {
  id: number;            // autoincrement PK
  point_order: number[]; // ordered list of routing point IDs
  line_id: number | null; // FK → lines.id (ON DELETE SET NULL)
  stats?: LineStats;     // copied from the linked line's geometry stats
  points: RoutingPoint[];
  profile: RoutingProfile; // the route-level routing profile (NOT NULL, always present)
}

RoutingPoint {
  id: number;
  geometry: Point;                 // GeoJSON Point (SRID 4326, POINTZ)
  route_id: number;                // FK → routes.id (DB column only, not on the TS type)
  profile?: RoutingProfile;        // only meaningful when inheritMode === 'own', otherwise null
  inheritMode?: RoutingPointInheritMode; // defaults to 'route'
}
```

**Profile inheritance modes** (`RoutingPointInheritMode`):

| Mode      | Behavior                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| `'route'` | Inherits from the Route's `profile`. The route always has a profile, so this always resolves.                    |
| `'prev'`  | Inherits from the previous point's resolved profile. If it's the first point, falls back to the Route's profile. |
| `'own'`   | Uses the point's own explicit `profile`. This is the only mode where `RoutingPoint.profile` is meaningful.       |

The default inherit mode for new points is `'route'` (`DEFAULT_INHERIT_MODE` constant).

**Route ↔ Line relationship**: A route is created with `line_id = null`.
When the user adds waypoints and `processRouting` runs, it calls
`updateLineFromSegments` which:

1. Fetches brouter coordinates for each consecutive pair of waypoints
2. Creates a new line (or updates an existing one) with the combined geometry
3. Sets `route.line_id = newLine.id` via `updateRoute`

A route can exist with zero points — the `fetchRoutes` fallback handles this
(see below). Stopping route planning asks what to do with the route (see
"Stopping route planning"). Kept routes can be re-loaded later.

## Redux state (`routing/slice.ts`)

```ts
RoutingState {
  initialized: boolean;
  brouterAvailable: null | boolean; // null = unchecked, boolean = availability check result
  isRouting: false | number;  // false = inactive; number = active route ID
  routingLineId: null | number; // line ID linked to the active route
  segments: Record<string, RoutingSegment>; // brouter-computed path segments
  lastProfiles: LastProfiles;  // persisted "global" routing profiles per provider
  lineWidth: number;           // routing line width (dp), persisted — drives the ramp path
  movedPointId: number | null; // waypoint currently being moved (move/drop gesture-workaround)
}
```

`movedPointId` is runtime-only (not persisted). `setMovedPointId` sets it,
`selectMovedPointId` reads it, and `setIsRouting` clears it on route
switch/stop.

### Key thunks

| Thunk                                    | What it does                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| `setIsRouting(routeId \| false)`         | Sets `isRouting`. Listener auto-triggers `processRouting` when truthy.        |
| `stopRouting(choice)` (`stopRouting.ts`) | Stops route planning; `keep`, `removeFromMap` or `delete`.                    |
| `setRoutingLineId(lineId)`               | Action creator. Sets `routingLineId`. Persisted to storage.                   |
| `processRouting(queryClient, options?)`  | Fetches points, computes segments via brouter, creates/updates line geometry. |

### `processRouting` flow

```
1. Fetch route's points and profile from DB (getPointsForRouteId)
2. Use lastProfiles as fallback for routeProfile if it somehow missing
3. For each consecutive pair → resolve profile via resolveProfileForPoint → call brouter (getCoordsFromRouting)
4. If updateLine !== false:
     updateLineFromSegments(routeId, segments, queryClient):
       a. If no segment has usable positions → return {} (no line created)
       b. Fetch route to check existing line_id
       c. If line_id exists → updateLine(line_id, newGeometry)
       d. If line_id is null → createLines([newGeometry]) → updateRoute(routeId, { line_id: newId })
       e. Invalidate: ['route', routeId], ['lineGeom', lineId], ['lines', [lineId]], ['routeForLine', lineId]
     The stored line holds at most LINE_MAX_POINTS points: longer routes are simplified
     per segment (aggregateSegmentsToCoords), and each segment keeps its two ends.
   If updateLine === false (restore / re-load):
     Fetch route from DB, read line_id, re-select the line, invalidate route + line caches
5. Dispatch segments to store
```

`processRouting` is called with `updateLine: true` (default) when points are
added/deleted/reordered. It's called with `updateLine: false` by the listener
middleware when a persisted route is re-loaded via `setIsRouting(routeId)`.

## Profile inheritance system

### `resolveProfileForPoint` (`utils.ts`)

Resolves which `RoutingProfile` a point uses for its outgoing segment.
Called by `processRouting` (for each consecutive point pair) and by
components that display resolved profile info.

```
resolveProfileForPoint(point, index, points, routeProfile):
  mode = point.inheritMode ?? DEFAULT_INHERIT_MODE  // 'route'

  if mode === 'own'    → return point.profile
  if mode === 'route'  → return routeProfile
  if mode === 'prev':
    if index === 0     → return routeProfile (first point falls back to route)
    else               → recursively resolve the previous point
```

The function is **pure** — it does not access Redux state. Callers are
responsible for providing a valid `routeProfile` and handling the
`lastProfiles` → `DEFAULT_PROFILE` fallback chain themselves.

### Custom .brf profile files (`BrouterOptions.profilePath`)

BRouter profiles (.brf) can be selected per route/point via
`BrouterOptions.profilePath` (absolute path or `content://` URI). A single
"Profile" row (`ProfileRowControl` in `ProfileEditControls`) merges the old
vehicle picker with the file picker: its first group lists the built-in
profiles (car/bicycle/foot → `v`, no `profilePath`), followed by `.brf` files
from `appDirs.brouterProfiles` (native subdir registered in `HelperModule`)
and a SAF "custom" option.

- At routing time `getBrouterCoords` reads the file (`react-native-fs`
  `readFile`) and sends its content as `remoteProfile` — BRouter then ignores
  `v`/`fast`. A missing/unreadable file rejects with the i18n key
  `routing.profileFileMissing`, which flows into `segment.errorMsg` and is
  rendered by `PointsList`/`RoutingMapView` like any other segment error.
- Selecting a built-in vehicle clears `profilePath` (and vice versa). When a
  profile file is selected, the fast control in `ProfileEditControls` is
  disabled (not hidden); `compressionMode` still applies.
  `RoutingProfileInfo` displays the profile file name instead of
  vehicle/fast labels.
- `profilePath` is serialized with the rest of `BrouterOptions` (DB JSON
  columns + `lastProfiles`), so `getChangedSegmentIds`' `isEqual` comparison
  picks up profile-file changes automatically.

### Segment recalculation optimization (`getChangedSegmentIds`)

When a profile change occurs (route profile edit, or point inheritMode/profile
edit), the system avoids unnecessary BRouter recomputation by only deleting
segments whose **resolved profile actually changed**.

`getChangedSegmentIds(points, routeProfile, options)` walks points from
`startIdx` forward, comparing `resolveProfileForPoint` against old vs new
state. It stops on the first unchanged profile (`!isEqual`) — any subsequent
`'prev'` points inherit from that unchanged ancestor, so their segments also
haven't changed.

Used by both `EditPointModal` and `RouteProfileModal`. After computing the
segment IDs, they dispatch `deleteSegments(segmentIds)` + `processRouting()`.

### `setLastProfile` / `lastProfiles`

The Redux `lastProfiles` object serves as the "global routing profile" — it is
persisted across sessions and used to initialize the route profile when creating
a new route. Whenever the user saves a profile edit (point's own profile in
`EditPointModal`, or the route profile in `RouteProfileModal`), the system
dispatches `setLastProfile(profile)` to keep `lastProfiles` in sync.

## Listener middleware (`routing/connectStorage.ts`)

| Listener    | Trigger                                  | Effect                                                                                                  |
| ----------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Persistence | `setIsRoutingAction`, `setRoutingLineId` | Saves settings to `DefaultPreference`                                                                   |
| Auto-load   | `setIsRoutingAction` with truthy payload | Waits for the map/DEM to be ready, then dispatches `processRouting(queryClient, { updateLine: false })` |

The auto-load listener means: **calling `dispatch(setIsRouting(routeId))` is
sufficient to re-load a persisted route.** The listener picks it up and
dispatches `processRouting` which fetches points and computes segments.

On app start the listener fires during store init, before `MapContainer` has
mounted — the altitude handle (`altitudeService`) is not wired yet and
segment altitude enrichment would silently keep z=0. The listener therefore
awaits `listenerApi.condition` until `baseMap` settings are restored and
either no DEM dir is configured (`baseMap.hgtDirPath == null`) or the map
handle is wired (`altitudeService.getHandle() !== null`), with a 15 s
timeout fallback that processes without altitude rather than never. After
the wait it re-checks `routing.isRouting` (the route may have been stopped
meanwhile) before dispatching. User-triggered `setIsRouting` calls are
unaffected: the handle is already wired and the condition passes
immediately.

### Gotcha: `routingLineId` cleared on route switch

When `setIsRoutingAction` is dispatched, the reducer clears `routingLineId`
to `null`. The listener fires `processRouting` immediately after, but the
`initializeFromStorage` function dispatches `setIsRoutingAction` first,
then `setRoutingLineId` second — the listener fires on the first dispatch,
before the second has happened.

The `updateLine: false` branch works around this by fetching `line_id`
from the DB directly (via `queryRoute`), rather than reading the
potentially-stale `routingLineId` from Redux state.

The `RowRouting` button also calls `selectLine(lineTemp.id, true)` after
dispatching `setIsRouting(route.id)` for immediate UI feedback — the
asynchronous `processRouting` will also re-select the line when it completes,
but the synchronous call gives instant response.

## React Query layer

| Query key                  | fetcher             | What it returns                          |
| -------------------------- | ------------------- | ---------------------------------------- |
| `['route', routeId]`       | `queryRoute`        | Full `Route` with points, or `null`      |
| `['routeForLine', lineId]` | `queryRouteForLine` | Route whose `line_id` matches, or `null` |

### `fetchRoutes` fallback for zero-point routes

`fetchRoutes` starts from `routingPointsTable` and LEFT JOINs to `routesTable`.
A route with **zero points** produces zero rows from this join — it's invisible.
Two fallbacks exist:

1. **`routeId` fallback**: queries `routesTable` directly by `id`, returns a
   `Route` with empty `points[]` and `stats: {}`.
2. **`lineId` fallback** (same pattern): queries `routesTable` directly by
   `line_id`, returns a skeleton `Route`.

Without these, callers like `queryRouteForLine` would return `null` for
perfectly valid routes that just don't have any waypoints yet.

### Cache invalidation

All code paths that mutate route data or the route-line relationship MUST
invalidate these query keys:

- `['route', routeId]` — the route itself
- `['routeForLine', lineId]` — reverse lookup from line to route
- `['lineGeom', lineId]` — map rendering
- `['lines', [lineId]]` — line list queries
- `['lines']` (exact) — when a new line is created

These invalidations happen in `processRouting` after `updateLineFromSegments`
completes. If you add a new write path that changes `route.line_id` or
creates/deletes lines, you must add the corresponding invalidations.

## Route lifecycle

```
createRoute(profile)       → INSERT route (line_id = NULL, point_order = [], profile = lastProfiles.current)
  → dispatch(setIsRouting(newId))

User adds waypoints       → createRoutingPoints({ inheritMode: 'route' })
  → dispatch(processRouting(queryClient))  [updateLine: true]
    → resolveProfileForPoint for each segment → brouter → creates line → sets route.line_id

User edits point profile  → EditPointModal (route/prev/own SegmentedButtons)
  → getChangedSegmentIds computes which segments actually changed
  → deleteSegments + processRouting

User edits route profile  → RouteProfileModal
  → getChangedSegmentIds with newRouteProfile
  → deleteSegments + setLastProfile + processRouting

User stops routing        → see "Stopping route planning"

User deletes line         → FK ON DELETE SET NULL → route.line_id = NULL
  → route is orphaned but still exists
  → routing can still be re-loaded; the line can be re-created by processRouting

Bulk delete lines         → useDeleteLines calls deleteLines(ids)
  → must also dispatch setLinesSelected(…) to sync Redux
  → routes with line_id in deleted set become orphaned
```

### Stopping route planning

The X of the drawer panel (`useStopRoutingModal`) opens `StopRoutingModal`.
Closing it continues routing. `stopRouting(choice)` does the rest:

| Choice          | Route and waypoints | Line                  |
| --------------- | ------------------- | --------------------- |
| `keep`          | stay                | stays on the map      |
| `removeFromMap` | stay                | stays, but deselected |
| `delete`        | deleted             | deleted               |

With fewer than 2 waypoints there is no modal, the route is deleted: without a
line it couldn't be opened again.

`keep` before the line exists (first calculation still running) notes the
route in `routesAwaitingLine`; `processRouting` then selects the new line.

Other ways of stopping (the bulk action "Remove from map", deleting the line,
switching the database) keep the route.

`delete` is the only path which deletes a route, and only when the user chose
it. Never delete routes automatically otherwise.

Route, waypoints and line are deleted in one transaction
(`deleteRouteAndLine`).

`delete` passes `skipLineCleanup` to `setIsRouting`, so the background cleanup
of that thunk doesn't work on the same line. What refers to the deleted line is
dropped by `cleanupDeletedLines` (`lines/utils`), as for other line deletions.

**Deleting while BRouter calculates**: a running `processRouting` still reaches
`updateLineFromSegments`. It does nothing when the route is gone, and both it
and the deletion hold `withRouteLock(routeId)` (`routeLock.ts`), so no line is
created which no route refers to.

## Key components and hooks

| Component/Hook                 | File                                                                 | Role                                                                                                                                                                          |
| ------------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useToggleRouting`             | `components/DrawerTopBar/useToggleRouting.ts`                        | Start/stop routing toggle; creates route with profile from lastProfiles; starting keeps the drawer open, stopping collapses it (`expand(false)`); `handleStopRouting(choice)` |
| `useStopRoutingModal`          | `hooks/useStopRoutingModal.tsx`                                      | The X of the drawer panel: asks, or deletes a route with fewer than 2 waypoints                                                                                               |
| `useActions`                   | `components/DrawerTopBar/useActions/index.ts`                        | Composes routing action hooks                                                                                                                                                 |
| `useActionAppendPoint`         | `components/DrawerTopBar/useActions/useActionAppendPoint.ts`         | Add waypoint (inheritMode: 'route') at current map center                                                                                                                     |
| `useActionDeleteLastPoint`     | `components/DrawerTopBar/useActions/useActionDeleteLastPoint.ts`     | Remove last waypoint                                                                                                                                                          |
| `useActionHitState`            | `components/DrawerTopBar/useActions/useActionHitState.ts`            | Live hit-testing of map center vs rendered segments/waypoints (see Gesture-workaround actions)                                                                                |
| `useActionCutSegment`          | `components/DrawerTopBar/useActions/useActionCutSegment.ts`          | Insert waypoint at snapped on-segment position, immediately start moving it                                                                                                   |
| `useActionMovePoint`           | `components/DrawerTopBar/useActions/useActionMovePoint.ts`           | Move the center-nearest waypoint; becomes "Discard moving" while active                                                                                                       |
| `useActionDropPoint`           | `components/DrawerTopBar/useActions/useActionDropPoint.ts`           | Persist the moved waypoint at the map center and reprocess segments                                                                                                           |
| `useActionDeletePointAtCenter` | `components/DrawerTopBar/useActions/useActionDeletePointAtCenter.ts` | Delete the center-nearest waypoint (keeps ≥ 2)                                                                                                                                |
| `useActionSetLineWidth`        | `components/DrawerTopBar/useActions/useActionSetLineWidth.ts`        | "Set route width" — swaps the burger popover to the preset-width `LineWidthControl` menu (last action, after a divider)                                                        |
| `RoutingActionsButton`         | `components/RoutingActionsButton.tsx`                                | Custom popover menu with routing actions + "Set route width" (divider + `LineWidthControl` swap)                                                                               |
| `RowRouting`                   | `../lines/components/LineEditModal/RowRouting.tsx`                   | Load/activate a line's route from LineEditModal                                                                                                                               |
| `useRoute`                     | `hooks/useRoute.ts`                                                  | Fetch active route from Redux + React Query                                                                                                                                   |
| `EditPointModal`               | `components/EditPointModal.tsx`                                      | Edit point profile/inheritMode; snapshotting on first 'own' switch                                                                                                            |
| `RouteProfileModal`            | `components/RouteProfileModal.tsx`                                   | Edit route-level profile with point usage stats                                                                                                                               |
| `RoutingProfileInfo`           | `components/RoutingProfileInfo.tsx`                                  | Read-only profile display (resolved profile + inheritMode label)                                                                                                              |
| `ProfileEditControls`          | `components/ProfileEditControls.tsx`                                 | Reusable profile editing UI shared by both modals                                                                                                                             |

## Colour ramp

- **`SLOPE_COLOR_RAMP`** (`constants.ts`) — the slope ramp (percent,
  -20…+20) `RoutingMapView` renders segments with via
  `LayerPathColorRamp`. Kept in sync with the chart's `SLOPE_STOPS`.
- **`selectLineColorRamps`** (registered in `index.ts`) — declares the
  routing line's ramp to `FeatureRegistry.getLineColorRamps()`. The
  routing line renders itself (live brouter segments), so this
  declaration only drives the line-list legend column
  (`ColorRampColumn` in the lines feature), not `LinesMapView` rendering.

## Gesture-workaround actions

The routing drawer has no true drag gestures — actions are driven by the
**map center** (crosshair) plus menu buttons in `DrawerTopBar`:

- **Hit-testing** (`utils.ts`): `projectLngLatToCenterDpOffset` (plain Web
  Mercator, dp offset from center; with `view` also bearing and tilt, but no
  perspective and no heights, so it is only right close to the center), `getNearestSegmentHit` (nearest rendered
  segment within `ROUTING_GESTURE_THRESHOLD_DP` = 30dp, returns the snapped
  `[lng, lat]` and the `insertIndex` in `point_order`), `getNearestPointHit`
  (nearest waypoint), and `getAdjacentSegmentRecordIds` (the two segment keys
  touching a point). `useActionHitState` memoizes the simplified segment
  coords (same `getSimplifiedSegmentCoords` + `ROUTING_SIMPLIFY_TOLERANCE` as
  `RoutingMapView`) and re-runs the hit tests each map-update tick, storing
  only the reduced hit state (`segmentRecordId` / `pointId`) so the drawer
  re-renders on hit-target changes only; `getHits(event)` recomputes the full
  hit from a live event for the action callbacks.
- **Menu disabling**: each action's `disabled()` closure reflects the live
  hit state (e.g. cut disabled when no segment is under the center). The
  generic `MenuControl` greys out disabled options.
- **Move mode** (`movedPointId`): `movePoint` deletes the adjacent segment
  cache (`deleteSegments(getAdjacentSegmentRecordIds(...))`) and sets
  `movedPointId`. `RoutingMapView` polls the live center and replaces the
  moved point's coordinates (`effectivePoints`), so the marker follows the
  crosshair and the uncached adjacent segments render as the blue
  placeholder lines that follow the center. Dropping happens via the
  long-press context menu (`RoutingMovingSource`: "Drop point here" /
  "Discard moving") or the popover menu's move/drop entries — the
  DrawerTopBar no longer has a dedicated plus/drop button (removed in
  favour of the map long-press context menu actions).
- **Cut**: `createRoutingPoints([{feature}], routeId, index)` inserts the
  waypoint at `insertIndex` (new optional index param — splices into
  `point_order` instead of appending), deletes the cut segment's cached
  geometry, and sets `movedPointId` to the new point. **`processRouting` is
  deferred until the point is dropped/discarded.**
- **Drop**: `updateRoutingPoint` moves the geometry to the center, then the
  adjacent segments are deleted again (they may not have been deleted if the
  move started from a cut whose new ids were never cached) and
  `processRouting` recomputes them. **Moving a point keeps the same segment
  record ids (`fromId_toId`), so `processRouting` would reuse stale cached
  geometry without the deletion.**
- **Discard** (move menu entry while active): clears `movedPointId` without
  touching DB geometry and runs `processRouting` — the point stays wherever
  it is (a cut point stays at its snapped position).

## Gotchas

- **Stopping keeps the route** unless the user chose "Delete forever" (or it
  had fewer than 2 waypoints). Re-load via `dispatch(setIsRouting(routeId))`
  or the `RowRouting` button in `LineEditModal`.

- **`route.profile` is always required** (NOT NULL in schema). When a route is
  created, `useToggleRouting` sets it from `lastProfiles`. All profile
  resolution paths can safely assume it exists.

- **`RoutingPoint.profile` is only meaningful when `inheritMode === 'own'`**.
  For `'route'` and `'prev'` modes, the profile field is null/undefined in the DB.
  The resolved profile is computed at runtime via `resolveProfileForPoint`.

- **New points default to `inheritMode: 'route'`**. The `getNextProfile` logic
  is removed — the Route's profile is the source of truth for new points.

- **`route.line_id` is only set by `processRouting`**: no other code path
  writes it. It's set asynchronously after brouter returns coordinates. Until
  that completes, `line_id` is `null` and `queryRouteForLine` returns `null`.

- **`updateLine: false` means no line geometry update**: the restore/re-load
  path does not re-compute line geometry. It assumes the geometry is already
  correct from a prior `updateLine: true` call.

- **The `routingLineId` in Redux is cleared when switching routes**: the
  `setIsRoutingAction` reducer sets `routingLineId = null`. If you need the
  line association after switching routes, fetch the route and read its
  `line_id` field from the DB, don't rely on Redux state.

- **Cache invalidation**: `staleTime: Infinity` means queries never auto-refetch.
  Any code that mutates routes, points, or the route-line association MUST
  call `invalidateQueries` on the affected keys. The invalidation list in
  `processRouting` is the canonical reference.

- **Don't delete segments blindly on profile changes**: use `getChangedSegmentIds`
  to compare resolved profiles before/after. This avoids expensive BRouter
  recomputation for segments whose effective profile didn't actually change.

- **`setLastProfile` dispatches are required** whenever a profile is saved
  (point's own profile or route profile), so `lastProfiles` in Redux stays in
  sync as the "global routing profile default".

## Map context menu sources + shared point actions

- **`mapContextMenuSources/`** — long-press sources for the mapContextMenu
  feature: `RoutingMovingSource` (drop here/discard — overrides while
  `movedPointId` is set), `RoutingWaypointSource` (move/delete; resolves the
  pressed point via `routingLayerRegistry` with a 30 dp screen-distance
  fallback), `RoutingSegmentSource` (cut at `hit.nearestPoint`; disabled when
  a waypoint is under the press), `RoutingMapSource` (append routing point on
  the empty map).
- **`layerRegistry.ts`** — module-level `segmentUuidByRecordId` /
  `markerUuidByPointId` fed by RoutingMapView's `onCreate`/`onRemove`;
  consumed by the sources.
- **`hooks/usePointActions.ts`** — shared stable callbacks
  (`appendPointAt`, `cutSegmentAt`, `movePoint`, `dropPointAt`,
  `discardMoving`, `deletePoint`) taking explicit `[lng, lat]` — used by the
  menu sources. Uses the AGENTS.md ref pattern (`useMutation` returns a new
  object per render — callbacks read state/mutations through refs so the
  sources' option arrays stay stable; without it the menu update loop fires).
  The drawer action hooks predate this hook and keep their own mutation
  copies (duplication noted — could be refactored onto it later).
