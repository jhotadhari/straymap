/**
 * Reading a part of the store for the command `get`, and fitting it into one
 * line of the log.
 */

/** Android cuts a line of the log at about 4000 bytes, with its tag. */
export const MAX_LINE_BYTES = 3900;

export const utf8Length = (text: string) => {
	let bytes = 0;
	for (const character of text) {
		const code = character.codePointAt(0)!;
		bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
	}
	return bytes;
};

/**
 * The value at a path like `ui.uiItemKeys`. Only own properties, so nothing of
 * a prototype is reached, and arrays only by index. An empty path is refused:
 * the whole store is never answered.
 */
export const readPath = (state: unknown, path: string): unknown => {
	let value = state;
	for (const name of path.split('.')) {
		const isFound =
			'' !== name &&
			'object' === typeof value &&
			null !== value &&
			(!Array.isArray(value) || /^(0|[1-9]\d*)$/.test(name)) &&
			Object.prototype.hasOwnProperty.call(value, name);
		if (!isFound) {
			throw new Error('there is nothing at this path');
		}
		value = (value as Record<string, unknown>)[name];
	}
	// JSON would leave it out of the answer.
	return value ?? null;
};

/**
 * The answer of `get`. When its line would be too long, the value is the
 * beginning of the JSON text, as long as it fits.
 *
 * @param toLine the line in the log with this data
 */
export const fitAnswer = (path: string, value: unknown, toLine: (data: object) => string) => {
	const whole = { ok: true, path, value };
	if (utf8Length(toLine(whole)) <= MAX_LINE_BYTES) {
		return whole;
	}
	// By characters, so none is cut in half.
	const characters = Array.from(JSON.stringify(value));
	const cut = (length: number) => ({
		ok: true,
		path,
		isCut: true,
		value: characters.slice(0, length).join(''),
	});
	let fits = 0;
	let tooLong = Math.min(characters.length, MAX_LINE_BYTES) + 1;
	while (tooLong - fits > 1) {
		const middle = Math.floor((fits + tooLong) / 2);
		if (utf8Length(toLine(cut(middle))) <= MAX_LINE_BYTES) {
			fits = middle;
		} else {
			tooLong = middle;
		}
	}
	if (utf8Length(toLine(cut(fits))) > MAX_LINE_BYTES) {
		throw new Error('the path is too long');
	}
	return cut(fits);
};
