/**
 * Internal dependencies
 */
import type { OnlineAccessEntry } from './types';

/**
 * The addresses that no entry covers. Only `https` addresses of a declared
 * server are covered.
 */
export const findUndeclaredUrls = (
	urls: readonly string[],
	entries: readonly OnlineAccessEntry[]
): string[] => {
	const servers = new Set(entries.map(({ server }) => server));
	return urls.filter((url) => {
		const host = /^https:\/\/([^/?#]+)/.exec(url)?.[1];
		return !host || !servers.has(host);
	});
};

/** The other hosts that the server of an address is declared to pass it on to. */
export const getRedirectHosts = (url: string, entries: readonly OnlineAccessEntry[]): string[] => {
	const host = /^https:\/\/([^/?#]+)/.exec(url)?.[1];
	return entries.flatMap(({ server, redirectsTo }) =>
		server === host ? (redirectsTo ?? []) : []
	);
};
