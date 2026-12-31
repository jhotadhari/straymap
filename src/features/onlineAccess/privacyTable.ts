/**
 * Writes the table of the online access entries into PRIVACY.md. Used by
 * `yarn onlineAccessTable` and its test, so it only imports types.
 */

/**
 * Internal dependencies
 */
import type { OnlineAccessEntry } from './types';

export const TABLE_START = '<!-- online-access:start -->';
export const TABLE_END = '<!-- online-access:end -->';

export type Translate = (key: string) => string;

const escapeCell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n+/g, ' ');

const row = (cells: string[]) => `| ${cells.map(escapeCell).join(' | ')} |`;

export const buildPrivacyTable = (entries: readonly OnlineAccessEntry[], t: Translate): string =>
	[
		row([
			'What for',
			'Server',
			'When',
			'What is sent',
		]),
		'|---|---|---|---|',
		...entries.map(({ purpose, server, redirectsTo, when, sends }) =>
			row([
				t(purpose),
				(server === null ? t('onlineAccess.serverYours') : `\`${server}\``) +
					(redirectsTo?.length
						? ` (${t('onlineAccess.passesOnTo')} ${redirectsTo.map((host) => `\`${host}\``).join(', ')})`
						: ''),
				t(`onlineAccess.when.${when}`),
				`${t('onlineAccess.ipAddress')}, ${t(sends)}`,
			])
		),
	].join('\n');

/** Replaces what is between the two markers. */
export const replacePrivacyTable = (markdown: string, table: string): string => {
	const start = markdown.indexOf(TABLE_START);
	const end = markdown.indexOf(TABLE_END);
	if (start < 0 || end < start) {
		throw new Error(`Missing ${TABLE_START} or ${TABLE_END}`);
	}
	return markdown.slice(0, start + TABLE_START.length) + `\n${table}\n` + markdown.slice(end);
};
