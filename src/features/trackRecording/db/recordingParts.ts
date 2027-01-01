/**
 * A track has no length limit, a line has one (LINE_MAX_POINTS).  So the
 * recording goes on in a new line when its line is full.  The new line, a
 * "part" of the track, starts with the end point of the one before.
 */

/**
 * External dependencies
 */
import { eq } from 'drizzle-orm';
import { omit } from 'lodash-es';

/**
 * Internal dependencies
 */
import { dbConnection } from '../../dbLoader/DBConnection';
import { dbOpExecute, parseReturningIds, withDbTransaction } from '../../dbLoader/utils';
import { queryLineGeom } from '../../lines/db/queryFns';
import { linesTable, tagsToLinesTable } from '../../lines/db/schema/schema';
import { RecordingPart, TrackPointInput, TrackSettings } from '../types';
import { computeTrackSummary, segmentLengthM, withEarlierParts } from '../utils';
import { queryTrackByLineId, queryTrackPointsByLineId } from './queryFns';
import { trackPointsTable, tracksTable } from './schema/schema';

export const recordingPartQueryKey = (lineId: number) => ['recordingPart', lineId];

/** The part which followed line `lineId` at or after `since`, if any. */
export const queryNextPartLineId = async (
	lineId: number,
	since: number
): Promise<number | null> => {
	const result = await dbOpExecute(
		`SELECT id FROM lines
		WHERE json_extract(data, '$.recordingPart.previousLineId') = ?
			AND json_extract(data, '$.recordingPart.createdAt') >= ?
		ORDER BY id DESC LIMIT 1`,
		[lineId, since]
	);
	const id = result.rows?.[0]?.id;
	return typeof id === 'number' ? id : null;
};

export const queryRecordingPart = async (lineId: number): Promise<RecordingPart | null> => {
	if (!dbConnection?.drizzle) {
		return null;
	}
	const rows = await dbConnection.drizzle
		.select({ data: linesTable.data })
		.from(linesTable)
		.where(eq(linesTable.id, lineId))
		.limit(1);
	return rows[0]?.data?.recordingPart ?? null;
};

/**
 * Create the part that follows line `lineId`, holding that line's end point
 * and `coord`.  It gets the same tags and a track of its own.  One
 * transaction: on an error nothing is left behind, and it can be tried again.
 */
export const createNextRecordingPart = async ({
	lineId,
	coord,
	point,
	settings,
	formatDate,
}: {
	lineId: number;
	coord: [
		number,
		number,
		number,
	];
	/** Metadata of `coord`. */
	point: Omit<TrackPointInput, 'track_id' | 'line_id' | 'point_index'>;
	/** For a line that has no track. */
	settings: TrackSettings;
	/** Names the track when its first line has no title. */
	formatDate: (date: string) => string;
}): Promise<{
	lineId: number;
	trackId: number;
	recordingPart: RecordingPart;
	/** Length of the track up to and including `coord`. */
	distanceM: number;
}> => {
	const drizzle = dbConnection.drizzle!;

	const coordinates = (await queryLineGeom({ queryKey: ['lineGeom', lineId] }))?.geometry
		?.coordinates;
	const [line] = await drizzle
		.select({
			title: linesTable.title,
			created_at: linesTable.created_at,
			custom_date: linesTable.custom_date,
			data: linesTable.data,
		})
		.from(linesTable)
		.where(eq(linesTable.id, lineId))
		.limit(1);
	if (!coordinates?.length || !line) {
		throw new Error(`Line ${lineId} not found`);
	}
	const tags = await drizzle
		.select({ tag_id: tagsToLinesTable.tag_id })
		.from(tagsToLinesTable)
		.where(eq(tagsToLinesTable.line_id, lineId));
	const track = await queryTrackByLineId(lineId);
	const points = await queryTrackPointsByLineId(lineId);

	const previous: RecordingPart | undefined = line.data?.recordingPart;
	const summary = computeTrackSummary(coordinates, points);
	const total = withEarlierParts(summary, previous?.before);
	const part = (previous?.part ?? 1) + 1;
	const recordingPart: RecordingPart = {
		part,
		previousLineId: lineId,
		createdAt: Date.now(),
		before: {
			startTime: total.startTime,
			distanceM: total.distanceM,
			movingDurationMs: total.movingDurationMs ?? 0,
			ascentM: total.ascentM,
			descentM: total.descentM,
			maxSpeedMps: total.maxSpeedMps,
			pointCount: total.pointCount - 1,
			minElevation: total.minElevation,
			maxElevation: total.maxElevation,
		},
	};

	// The number of parts isn't known while recording, so no "(k/n)".
	let title = line.title ?? formatDate(line.custom_date ?? line.created_at);
	const suffix = ` (${previous?.part})`;
	if (previous && title.endsWith(suffix)) {
		title = title.slice(0, -suffix.length);
	}

	const shared = points.find((p) => p.point_index === coordinates.length - 1);

	const endPoint = coordinates[coordinates.length - 1];
	const distanceM = total.distanceM + segmentLengthM(endPoint, coord);

	return withDbTransaction(async (exec) => {
		const [newLine] = parseReturningIds(
			await exec(
				drizzle
					.insert(linesTable)
					.values({
						title: `${title} (${part})`,
						data: { recordingPart },
						geometry: {
							type: 'LineString',
							coordinates: [endPoint, coord],
						},
					})
					.returning({ id: linesTable.id })
			)
		);
		if (!newLine) {
			throw new Error(`No id returned for the part after line ${lineId}`);
		}
		if (tags.length) {
			await exec(
				drizzle
					.insert(tagsToLinesTable)
					.values(tags.map(({ tag_id }) => ({ tag_id, line_id: newLine.id })))
			);
		}
		const [newTrack] = parseReturningIds(
			await exec(
				drizzle
					.insert(tracksTable)
					.values({
						line_id: newLine.id,
						title: track?.title ?? null,
						settings: track?.settings ?? settings,
						data: {},
					})
					.returning({ id: tracksTable.id })
			)
		);
		if (!newTrack) {
			throw new Error(`No track id returned for the part after line ${lineId}`);
		}
		const ids = { track_id: newTrack.id, line_id: newLine.id };
		const rows: TrackPointInput[] = [{ ...point, ...ids, point_index: 1 }];
		if (shared) {
			rows.push({ ...(omit(shared, 'id') as TrackPointInput), ...ids, point_index: 0 });
		}
		for (const row of rows) {
			await exec(drizzle.insert(trackPointsTable).values(row));
		}
		if (track) {
			await exec(
				drizzle
					.update(tracksTable)
					.set({ data: summary })
					.where(eq(tracksTable.id, track.id))
			);
		}
		return { lineId: newLine.id, trackId: newTrack.id, recordingPart, distanceM };
	});
};
