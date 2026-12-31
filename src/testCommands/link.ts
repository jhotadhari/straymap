/** Only test builds know this scheme. */
export const SCHEME = 'straymaptest';

/**
 * Reads `straymaptest://<command>?name=value&…`. Returns null for other links.
 */
export const parseCommandLink = (url: string) => {
	const match = url.match(new RegExp(`^${SCHEME}://([^/?#]*)/?(?:\\?([^#]*))?`));
	if (!match) {
		return null;
	}
	const [
		,
		command,
		query = '',
	] = match;
	const params: Record<string, string> = {};
	query
		.split('&')
		.filter(Boolean)
		.forEach((pair) => {
			const [name, ...value] = pair.split('=');
			params[decodeURIComponent(name)] = decodeURIComponent(value.join('='));
		});
	return { command, params };
};
