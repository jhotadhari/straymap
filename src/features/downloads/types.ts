/** What to download and where to put it. */
export interface DownloadJob {
	/** Unique per source, stays the same between versions. */
	id: string;
	title: string;
	url: string;
	/** A zip is unpacked and then deleted, a file is kept as it is. */
	kind: 'zip' | 'file';
	/** The app folder of the storage, for example `mapfiles`. */
	folder: 'mapfiles' | 'mapstyles' | 'dem';
	/** Version of the file on the server. */
	date: string;
	/** Bytes to download. */
	size: number;
	/** Decides what is offered when the download is done. */
	category: 'map' | 'worldMap' | 'theme' | 'dem';
}

export type DownloadStatus = 'queued' | 'downloading' | 'unpacking' | 'interrupted' | 'failed';

export type DownloadErrorCode =
	'NETWORK' | 'HTTP' | 'NO_SPACE' | 'CANCELLED' | 'BROKEN_ZIP' | 'UNSAFE_ENTRY' | 'FILE';

export interface DownloadItem {
	job: DownloadJob;
	/** Root of the storage that it goes to. */
	volume: string;
	status: DownloadStatus;
	/** The download is complete, only unpacking is left. */
	isDownloaded?: boolean;
	error?: DownloadErrorCode;
}

/** What a finished download left on the storage. */
export interface InstalledRecord {
	job: DownloadJob;
	paths: string[];
}
