/**
 * The downloads that baseMap offers: maps, world maps and the Elevate theme.
 */

/**
 * Internal dependencies
 */
import { parseListing, ListingFile } from '../../downloads/listing';
import type { DownloadRequest } from '../../downloads/hooks/useStartDownload';
import { getNeededBytes } from '../../downloads/storage';
import type { DownloadItem, DownloadJob, InstalledRecord } from '../../downloads/types';
import { FOLDERS, ListKey, selectFiles } from './files';
import sources from './sources.json';
import { ThemeSource, THEMES } from './themes';

export type FolderFiles = { [key: string]: ListingFile[] };

export const shippedFiles: FolderFiles = sources.folders;

export interface CatalogEntry {
	job: DownloadJob;
	group: string;
	/** The file that is there once it is unpacked. */
	installedName: string;
	/** Set for world maps. */
	zoom?: { from: number; to: number; isSmall: boolean };
	/** Set for themes. */
	theme?: ThemeSource;
}

const stem = (name: string) => name.replace(/\.[^.]*$/, '');

/** From names like `OAM-World-1-8-min-J80.zip`. */
const getZoom = (name: string) => {
	const match = /^OAM-World-(\d+)-(\d+)(-min)?-/.exec(name);
	return match
		? { from: Number(match[1]), to: Number(match[2]), isSmall: !!match[3] }
		: undefined;
};

const toEntry = (
	list: Exclude<ListKey, 'theme'>,
	group: string,
	folder: string,
	{ name, date, size }: ListingFile
): CatalogEntry => {
	const isZip = name.endsWith('.zip');
	return {
		group,
		...(list === 'world' && { zoom: getZoom(name) }),
		installedName: list === 'maps' ? `${stem(name)}_oam.osm.map` : `${stem(name)}.mbtiles`,
		job: {
			id: folder + name,
			title: stem(name).replace(/_/g, ' '),
			url: sources.server + folder + encodeURIComponent(name),
			kind: isZip ? 'zip' : 'file',
			folder: 'mapfiles',
			date,
			size,
			category: list === 'maps' ? 'map' : 'worldMap',
		},
	};
};

/** Nothing for a theme whose file the listing doesn't have. */
const toThemeEntry = (theme: ThemeSource, files: FolderFiles): CatalogEntry[] => {
	const { file } = theme;
	let found: { id: string; url: string; size: number; date: string } | undefined;
	if ('url' in file) {
		found = { ...file, id: `themes/${theme.name}` };
	} else {
		const folder = FOLDERS.find(({ key }) => key === file.folder)!.path;
		const listed = files[file.folder]?.find(({ name }) => name === file.name);
		found = listed && {
			id: folder + file.name,
			url: sources.server + folder + encodeURIComponent(file.name),
			size: listed.size,
			date: listed.date,
		};
	}
	return found
		? [
				{
					group: 'theme',
					installedName: theme.mainFile,
					theme,
					job: {
						...found,
						title: theme.name,
						kind: 'zip',
						folder: 'mapstyles',
						// Themes have folders with the same names.
						subFolder: theme.name,
						category: 'theme',
						mainFile: theme.mainFile,
						mayBecomeStandard: theme.mayBecomeStandard,
					},
				},
			]
		: [];
};

export const getEntries = (
	list: ListKey,
	files: FolderFiles,
	themes: readonly ThemeSource[] = THEMES
): CatalogEntry[] =>
	list === 'theme'
		? themes.flatMap((theme) => toThemeEntry(theme, files))
		: FOLDERS.filter((folder) => folder.list === list).flatMap(({ key, path }) =>
				(files[key] ?? []).map((file) => toEntry(list, key, path, file))
			);

export const searchEntries = (entries: CatalogEntry[], search: string) => {
	const words = search.toLowerCase().split(/\s+/).filter(Boolean);
	return entries.filter(({ job }) =>
		words.every((word) => job.title.toLowerCase().includes(word))
	);
};

export type EntryState = 'notInstalled' | 'downloading' | 'installed' | 'newer';

export const getEntryState = (
	{ job, installedName }: CatalogEntry,
	{
		item,
		record,
		existingPaths,
	}: {
		item?: DownloadItem;
		record?: InstalledRecord;
		existingPaths: string[];
	}
): EntryState => {
	if (item) {
		return 'downloading';
	}
	if (record?.paths.some((path) => existingPaths.includes(path))) {
		return record.job.date < job.date ? 'newer' : 'installed';
	}
	// Put there by the user: the version is not known.
	return existingPaths.some((path) => path.endsWith(`/${installedName}`))
		? 'installed'
		: 'notInstalled';
};

/** A theme download that broke off is tried again with the next map. */
export const getThemeState = (
	theme: CatalogEntry,
	found: Parameters<typeof getEntryState>[1]
): EntryState => {
	const status = found.item?.status;
	return status === 'interrupted' || status === 'failed'
		? 'notInstalled'
		: getEntryState(theme, found);
};

/**
 * A map, with the theme if wanted and not there yet. The theme comes first: it
 * is small.
 */
export const getMapRequest = (
	map: DownloadJob,
	theme: CatalogEntry | undefined,
	themeState: EntryState
): DownloadRequest => {
	const jobs = theme && themeState === 'notInstalled' ? [theme.job, map] : [map];
	return {
		jobs,
		title: map.title,
		size: jobs.reduce((sum, { size }) => sum + size, 0),
		neededBytes: jobs.reduce((sum, job) => sum + getNeededBytes(job), 0),
	};
};

/**
 * The current listings of the folders of a list. A folder that can't be read
 * keeps the shipped files. `mayFetch` is asked before each request.
 */
export const fetchFiles = async (
	list: ListKey,
	fetchText: (url: string) => Promise<string>,
	mayFetch: () => boolean = () => true
): Promise<FolderFiles> => {
	const files = { ...shippedFiles };
	for (const { key, path } of FOLDERS.filter((folder) => folder.list === list)) {
		if (!mayFetch()) {
			break;
		}
		try {
			const selected = selectFiles(
				list,
				parseListing(await fetchText(sources.server + path))
			);
			if (selected.length) {
				files[key] = selected;
			}
		} catch {
			// Without a connection every further request would fail, too.
			break;
		}
	}
	return files;
};
