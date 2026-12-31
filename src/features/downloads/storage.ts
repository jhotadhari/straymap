/**
 * Where downloads go: the media folder of one of the storages (internal, SD
 * card), and how much space they need. No native code here.
 */

/**
 * Internal dependencies
 */
import type { AbsPathsMap } from '../dirs/types';
import type { DownloadItem, DownloadJob } from './types';

/** The media folders, one per storage. The first is the internal one. */
export const getVolumes = (appDirs: AbsPathsMap): string[] => appDirs.externalMediaDirs ?? [];

export const isSdCard = (volume: string) => !volume.includes('/emulated/');

export const getDestDir = (volume: string, { folder, subFolder }: DownloadJob) =>
	[
		volume,
		folder,
		subFolder,
	]
		.filter(Boolean)
		.join('/');

export const getFileName = (url: string) => decodeURIComponent(url.split('/').pop()!);

/** Where the download is written to. A zip is hidden from the file lists. */
export const getTargetPath = (volume: string, job: DownloadJob) =>
	`${getDestDir(volume, job)}/${job.kind === 'zip' ? '.' : ''}${getFileName(job.url)}`;

/** Zips to delete: those that no download in the queue writes to. */
export const getStaleZips = (
	leftovers: string[],
	items: Pick<DownloadItem, 'job' | 'volume'>[]
) => {
	const targets = new Set(items.map(({ job, volume }) => getTargetPath(volume, job)));
	return leftovers.filter((path) => !targets.has(path));
};

/** The volume to use, or undefined if the user has to choose first. */
export const resolveVolume = (volumes: string[], chosen?: string): string | undefined => {
	if (volumes.length < 2) {
		return volumes[0];
	}
	return chosen && volumes.includes(chosen) ? chosen : undefined;
};

/** Where the user can put files of their own. */
export const getFolder = (volumes: string[], folder: DownloadJob['folder'], chosen?: string) => {
	const volume = resolveVolume(volumes, chosen) ?? volumes[0];
	return volume ? `${volume}/${folder}` : undefined;
};

/** Unpacked maps are about that much larger than their zip. */
const UNPACKED_FACTOR = 1.4;

/** Space that should stay free afterwards. */
const SPARE_BYTES = 200 * 1024 * 1024;

/** The zip and the unpacked files need space at the same time. */
export const getNeededBytes = ({ kind, size }: Pick<DownloadJob, 'kind' | 'size'>) =>
	Math.ceil(kind === 'zip' ? size * (1 + UNPACKED_FACTOR) : size);

export interface Warnings {
	isMetered: boolean;
	isSpaceShort: boolean;
}

/** What to ask about before a download starts. */
export const getWarnings = (
	neededBytes: number,
	freeBytes: number,
	isMetered: boolean
): Warnings => ({
	isMetered,
	isSpaceShort: freeBytes < neededBytes + SPARE_BYTES,
});

export const formatBytes = (bytes: number): string => {
	const units = [
		'B',
		'KB',
		'MB',
		'GB',
	];
	const unit = Math.min(units.length - 1, Math.floor(Math.log10(Math.max(1, bytes)) / 3));
	const value = bytes / 1000 ** unit;
	return `${value.toFixed(unit > 1 && value < 100 ? 1 : 0)} ${units[unit]}`;
};
