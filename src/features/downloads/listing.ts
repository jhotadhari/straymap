/**
 * Reads the folder listings of the download servers (the "Index of" pages of
 * nginx and Apache). Also used by `yarn downloadSources`, so no imports.
 */

export interface ListingFile {
	name: string;
	/** `2026-12-02T05:59`, server time. */
	date: string;
	/** Bytes. */
	size: number;
}

const MONTHS = [
	'Jan',
	'Feb',
	'Mar',
	'Apr',
	'May',
	'Jun',
	'Jul',
	'Aug',
	'Sep',
	'Oct',
	'Nov',
	'Dec',
];

/** The files of a listing. Folders and lines without a size in bytes are left out. */
export const parseListing = (html: string): ListingFile[] => {
	const line =
		/<a href="([^"?]+)">[^\n]*?<\/a>\s+(\d{2})-([A-Z][a-z]{2})-(\d{4}) (\d{2}:\d{2})\s+(\d+)\s*$/gm;
	const files: ListingFile[] = [];
	for (const [
		,
		href,
		day,
		monthName,
		year,
		time,
		size,
	] of html.matchAll(line)) {
		const month = MONTHS.indexOf(monthName!) + 1;
		if (!month || href!.includes('/')) {
			continue;
		}
		files.push({
			name: decodeURIComponent(href!),
			date: `${year}-${String(month).padStart(2, '0')}-${day}T${time}`,
			size: Number(size),
		});
	}
	return files;
};
