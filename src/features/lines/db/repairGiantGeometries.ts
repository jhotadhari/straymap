/**
 * External dependencies
 */
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { LineString } from 'geojson';

/**
 * Internal dependencies
 */
import { dbConnection } from '../../dbLoader/DBConnection';
import { parseReturningIds, withDbTransaction } from '../../dbLoader/utils';
import { trackPointsTable, tracksTable } from '../../trackRecording/db/schema/schema';
import { linesTable, tagsToLinesTable, linePointsTable } from './schema/schema';
import { logError } from '../../../lib/utils';
import { LINE_MAX_POINTS, limitPoints } from '../utils/limitPoints';

/** Bytes per XYZ point inside the SpatiaLite internal blob. */
const POINT_BYTES = 24;

/**
 * SpatiaLite internal blob layout (verified against production data):
 *   [0..1]   0x00 0x01 fixed markers
 *   [2..5]   SRID (uint32)
 *   [6..37]  MBR (4 doubles)
 *   [38]     0x7C marker
 *   [39..42] WKB type (uint32, little-endian — 1002 = LINESTRINGZ)
 *   [43..46] point count (uint32, little-endian)
 *   [47..]   count × (3 little-endian doubles: lng, lat, z)
 *   [end]    1 trailing end-marker byte
 */
const HEADER_BYTES = 47;
const TRAILER_BYTES = 1;

const BLOB_THRESHOLD_BYTES = HEADER_BYTES + TRAILER_BYTES + LINE_MAX_POINTS * POINT_BYTES;

const hexToBytes = (hex: string): Uint8Array => {
	const out = new Uint8Array(hex.length / 2);
	for (let i = 0; i < out.length; i++) {
		out[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
	}
	return out;
};

const decodeCoordinates = (
	bytes: Uint8Array,
	count: number
): [
	number,
	number,
	number,
][] => {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const coords: [
		number,
		number,
		number,
	][] = new Array(count);
	for (let i = 0; i < count; i++) {
		const off = HEADER_BYTES + i * POINT_BYTES;
		coords[i] = [
			view.getFloat64(off, true),
			view.getFloat64(off + 8, true),
			view.getFloat64(off + 16, true),
		];
	}
	return coords;
};

/**
 * Parse a SpatiaLite internal blob into coordinates.  Returns null when
 * the blob is not a plain little-endian LINESTRINGZ (SRID-agnostic — the
 * repair rebuilds SRID via GeomFromGeoJSON anyway).
 */
export const parseSpatiaLiteBlob = (
	hex: string,
	byteLength?: number
):
	| [
			number,
			number,
			number,
	  ][]
	| null => {
	const bytes = hexToBytes(hex);
	const len = byteLength ?? bytes.length;
	if (bytes.length < HEADER_BYTES + TRAILER_BYTES || bytes[38] !== 0x7c) {
		return null;
	}
	const type = bytes[39] + bytes[40] * 256 + bytes[41] * 65536 + bytes[42] * 16777216;
	const count = bytes[43] + bytes[44] * 256 + bytes[45] * 65536 + bytes[46] * 16777216;
	if (type !== 1002) {
		return null;
	}
	if (count < 2 || len !== HEADER_BYTES + TRAILER_BYTES + count * POINT_BYTES) {
		return null;
	}
	return decodeCoordinates(bytes, count);
};

/**
 * Split a line of `count` points into parts of 2 to LINE_MAX_POINTS points,
 * as ranges to `slice` with.  Each part starts with the end point of the part
 * before, so no segment is lost between them.
 */
export const partRanges = (count: number): { start: number; end: number }[] => {
	const ranges: { start: number; end: number }[] = [];
	let start = 0;
	while (count - start > LINE_MAX_POINTS) {
		ranges.push({ start, end: start + LINE_MAX_POINTS });
		start += LINE_MAX_POINTS - 1;
	}
	ranges.push({ start, end: count });
	return ranges;
};

/**
 * Copy the metadata of the point two parts share to the earlier one.  The
 * row itself stays where it is, for the later part.
 */
const copySharedPoint = (
	table: 'line_points' | 'track_points',
	from: { lineId: number; pointIndex: number },
	to: { lineId: number; pointIndex: number; trackId?: number }
) => {
	const columns =
		table === 'line_points'
			? 'timestamp, speed, data'
			: 'timestamp, speed, accuracy, bearing, gnss_altitude, elevation_source, data';
	const ids =
		to.trackId === undefined
			? { names: 'line_id', values: [to.lineId] }
			: { names: 'track_id, line_id', values: [to.trackId, to.lineId] };
	return {
		toSQL: () => ({
			sql: `INSERT INTO ${table} (${ids.names}, point_index, ${columns})
				SELECT ${ids.values.map(() => '?').join(', ')}, ?, ${columns} FROM ${table}
				WHERE line_id = ? AND point_index = ?`,
			params: [
				...ids.values,
				to.pointIndex,
				from.lineId,
				from.pointIndex,
			],
		}),
	};
};

/**
 * One-time repair: split stored LineStrings that exceed LINE_MAX_POINTS
 * into multiple line rows (same source, parts titled "name (k/n)", each
 * starting with the end point of the part before).
 *
 * Exception: the line of a planned route.  It must stay one line, because
 * the route refers to it and writes it as a whole, and it can be computed
 * again from the waypoints.  So it is simplified in place — unless it
 * carries per-point metadata, which would no longer match.
 *
 * The last part keeps the original row: what points at the line (route,
 * track, "continue last recording") goes on from its real end.  The other
 * parts are new rows with the same tags.  Per-point metadata moves along,
 * re-indexed to its part.  All of a line's changes are one transaction:
 * if anything fails, the line stays as it was.
 *
 * Reads geometry via plain SQL (hex(geometry), length(geometry)) — no
 * SpatiaLite functions, which crash on these blobs.  Writes go through
 * the regular drizzle lineString column type (GeomFromGeoJSON), which
 * is safe for the ≤30k-point parts.  Idempotent: once no oversized
 * blobs remain, the probe returns empty and every startup only pays for
 * one cheap length() scan.
 *
 * Returns the number of repaired lines.  Call once during dbLoader init,
 * after migrations and before any feature queries geometry.
 */
export const repairGiantGeometries = async (): Promise<number> => {
	if (!dbConnection?.op || !dbConnection?.drizzle) {
		return 0;
	}

	const probe = await dbConnection.op.execute(
		'SELECT id, hex(geometry) AS h, length(geometry) AS len FROM lines WHERE length(geometry) > ?',
		[BLOB_THRESHOLD_BYTES]
	);
	const rows = probe?.rows ?? [];
	if (!rows.length) {
		return 0;
	}

	let repaired = 0;
	for (const row of rows) {
		const lineId = row.id as number;
		const hex = row.h as string;
		const byteLength = row.len as number;
		try {
			const coordinates = parseSpatiaLiteBlob(hex, byteLength);
			if (!coordinates || coordinates.length <= LINE_MAX_POINTS) {
				continue;
			}

			const plannedRows = await dbConnection.op.execute(
				`SELECT 1 FROM routes WHERE line_id = ?1
					AND NOT EXISTS (SELECT 1 FROM line_points WHERE line_id = ?1)
					AND NOT EXISTS (SELECT 1 FROM track_points WHERE line_id = ?1)
				LIMIT 1`,
				[lineId]
			);
			if (plannedRows.rows.length > 0) {
				const [simplified] = limitPoints([coordinates]);
				await withDbTransaction((exec) =>
					exec(
						dbConnection
							.drizzle!.update(linesTable)
							.set({ geometry: { type: 'LineString', coordinates: simplified } })
							.where(eq(linesTable.id, lineId))
					)
				);
				repaired++;
				continue;
			}

			const ranges = partRanges(coordinates.length);

			// Row metadata (raw reads — no geometry involved).
			const metaRows = await dbConnection.op.execute(
				'SELECT title, created_at, custom_date, data FROM lines WHERE id = ?',
				[lineId]
			);
			const meta = metaRows.rows[0] as {
				title: string | null;
				created_at: string;
				custom_date: string | null;
				data: string | null;
			};
			const tagRows = await dbConnection.op.execute(
				'SELECT tag_id FROM tags_to_lines WHERE line_id = ?',
				[lineId]
			);
			const tagIds = tagRows.rows.map((r) => r.tag_id as number);
			const trackRows = await dbConnection.op.execute(
				'SELECT title, settings FROM tracks WHERE line_id = ? ORDER BY id DESC LIMIT 1',
				[lineId]
			);
			const track = trackRows.rows[0] as
				{ title: string | null; settings: string | null } | undefined;

			const getPart = (index: number) => ({
				title: meta.title ? `${meta.title} (${index + 1}/${ranges.length})` : meta.title,
				geometry: {
					type: 'LineString',
					coordinates: coordinates.slice(ranges[index].start, ranges[index].end),
				} as LineString,
			});

			await withDbTransaction(async (exec) => {
				const drizzle = dbConnection.drizzle!;
				const lastIndex = ranges.length - 1;

				for (let p = 0; p < lastIndex; p++) {
					const { start, end } = ranges[p];
					// The last point of this part is also the first of the next one.
					const shared = end - 1;
					const [part] = parseReturningIds(
						await exec(
							drizzle
								.insert(linesTable)
								.values({
									...getPart(p),
									created_at: meta.created_at,
									custom_date: meta.custom_date,
									data: meta.data ? JSON.parse(meta.data) : null,
								})
								.returning({ id: linesTable.id })
						)
					);
					if (!part) {
						throw new Error(`No id returned for part ${p + 1} of line ${lineId}`);
					}

					if (tagIds.length > 0) {
						await exec(
							drizzle
								.insert(tagsToLinesTable)
								.values(tagIds.map((tag_id) => ({ tag_id, line_id: part.id })))
						);
					}

					await exec(
						drizzle
							.update(linePointsTable)
							.set({
								line_id: part.id,
								point_index: sql`${linePointsTable.point_index} - ${start}`,
							})
							.where(
								and(
									eq(linePointsTable.line_id, lineId),
									gte(linePointsTable.point_index, start),
									lt(linePointsTable.point_index, shared)
								)
							)
					);
					await exec(
						copySharedPoint(
							'line_points',
							{ lineId, pointIndex: shared },
							{ lineId: part.id, pointIndex: shared - start }
						)
					);

					if (track) {
						// The summary in `data` is a cache — it is
						// recomputed for each part on the next read.
						const [partTrack] = parseReturningIds(
							await exec(
								drizzle
									.insert(tracksTable)
									.values({
										line_id: part.id,
										title: track.title,
										settings: track.settings ? JSON.parse(track.settings) : {},
										data: {},
									})
									.returning({ id: tracksTable.id })
							)
						);
						if (!partTrack) {
							throw new Error(
								`No track id returned for part ${p + 1} of line ${lineId}`
							);
						}
						await exec(
							drizzle
								.update(trackPointsTable)
								.set({
									track_id: partTrack.id,
									line_id: part.id,
									point_index: sql`${trackPointsTable.point_index} - ${start}`,
								})
								.where(
									and(
										eq(trackPointsTable.line_id, lineId),
										gte(trackPointsTable.point_index, start),
										lt(trackPointsTable.point_index, shared)
									)
								)
						);
						await exec(
							copySharedPoint(
								'track_points',
								{ lineId, pointIndex: shared },
								{
									lineId: part.id,
									pointIndex: shared - start,
									trackId: partTrack.id,
								}
							)
						);
					}
				}

				// What is left on the original row belongs to the last part.
				const { start: lastStart } = ranges[lastIndex];
				await exec(
					drizzle
						.update(linePointsTable)
						.set({ point_index: sql`${linePointsTable.point_index} - ${lastStart}` })
						.where(eq(linePointsTable.line_id, lineId))
				);
				await exec(
					drizzle
						.update(trackPointsTable)
						.set({ point_index: sql`${trackPointsTable.point_index} - ${lastStart}` })
						.where(eq(trackPointsTable.line_id, lineId))
				);
				await exec(
					drizzle
						.update(linesTable)
						.set(getPart(lastIndex))
						.where(eq(linesTable.id, lineId))
				);
			});

			repaired++;
		} catch (err) {
			logError('repairGiantGeometries.line', err);
		}
	}

	return repaired;
};
