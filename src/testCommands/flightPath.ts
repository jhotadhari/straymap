/**
 * The smooth path of a camera flight through key positions, the same every
 * time.
 */

export interface FlightKey {
	/** Seconds since the start. */
	t: number;
	center: [number, number];
	zoom: number;
	/**
	 * Where the viewer looks, in degrees, 90 is east. It may go beyond 360, so
	 * it keeps turning.
	 */
	heading: number;
	tilt: number;
}

export interface CameraPose {
	center: [number, number];
	zoomLevel: number;
	bearing: number;
	tilt: number;
}

/** Where Mercator ends. */
export const LAT_MAX = 85.05;

export const isLngLat = (lng: unknown, lat: unknown) =>
	Number.isFinite(lng) &&
	Number.isFinite(lat) &&
	Math.abs(lng as number) <= 180 &&
	Math.abs(lat as number) <= LAT_MAX;

/** Checks a list of key positions from outside. Throws if it can't be flown. */
export const parseFlightKeys = (value: unknown): FlightKey[] => {
	if (!Array.isArray(value) || value.length < 2) {
		throw new Error('a flight needs a list of at least 2 key positions');
	}
	value.forEach((key, i) => {
		const isValid =
			Number.isFinite(key?.t) &&
			(i === 0 ? key.t === 0 : key.t > value[i - 1].t) &&
			Array.isArray(key.center) &&
			isLngLat(key.center[0], key.center[1]) &&
			[
				key.zoom,
				key.heading,
				key.tilt,
			].every(Number.isFinite);
		if (!isValid) {
			throw new Error(
				`key position ${i} needs t (increasing from 0), center [lng, lat], zoom, heading and tilt`
			);
		}
	});
	return value;
};

/**
 * A smooth curve through all points which never overshoots (monotone cubic),
 * at rest at both ends.
 */
const curve = (x: number[], y: number[]) => {
	const n = x.length;
	const slope = (i: number) => (y[i + 1] - y[i]) / (x[i + 1] - x[i]);
	const m = y.map((_, i) => {
		if (i === 0 || i === n - 1) {
			return 0;
		}
		const a = slope(i - 1);
		const b = slope(i);
		if (a * b <= 0) {
			return 0;
		}
		const h0 = x[i] - x[i - 1];
		const h1 = x[i + 1] - x[i];
		return (3 * (h0 + h1)) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b);
	});
	return (t: number) => {
		let i = 0;
		while (i < n - 2 && t > x[i + 1]) {
			i++;
		}
		const h = x[i + 1] - x[i];
		const s = Math.min(1, Math.max(0, (t - x[i]) / h));
		const r = 1 - s;
		return (
			y[i] * (1 + 2 * s) * r * r +
			m[i] * h * s * r * r +
			y[i + 1] * s * s * (3 - 2 * s) -
			m[i + 1] * h * s * s * r
		);
	};
};

// Latitudes are interpolated as Mercator heights, so the movement is even on
// the screen.
const toY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const toLat = (y: number) => ((2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180) / Math.PI;

export const createFlightPath = (keys: FlightKey[]) => {
	const times = keys.map((key) => key.t);
	const [
		lng,
		y,
		zoom,
		heading,
		tilt,
	] = [
		(key: FlightKey) => key.center[0],
		(key: FlightKey) => toY(key.center[1]),
		(key: FlightKey) => key.zoom,
		(key: FlightKey) => key.heading,
		(key: FlightKey) => key.tilt,
	].map((get) => curve(times, keys.map(get)));

	const pose = (t: number): CameraPose => ({
		center: [lng(t), toLat(y(t))],
		zoomLevel: zoom(t),
		// vtm turns the map, not the viewer
		bearing: -heading(t) % 360,
		tilt: tilt(t),
	});

	return { pose, seconds: times[times.length - 1] };
};
