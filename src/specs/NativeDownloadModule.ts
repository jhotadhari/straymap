/**
 * External dependencies
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';
import type { UnsafeObject } from 'react-native/Libraries/Types/CodegenTypes';

export interface Spec extends TurboModule {
	/**
	 * Downloads to `target`, continuing a part that is there. Shows the
	 * progress in the notification of `taskId`. Rejects with an error code.
	 */
	download(
		id: string,
		url: string,
		target: string,
		taskId: number,
		/** Hosts, besides that of the url, that it may be passed on to. */
		redirectHosts: Array<string>
	): Promise<boolean>;
	/** Unpacks into `destDir`, and returns the files. Rejects with an error code. */
	unpack(id: string, zip: string, destDir: string, taskId: number): Promise<Array<string>>;
	/** Stops the download or unpacking of `id`. What is there is kept. */
	cancel(id: string): void;
	/** `{ done, total }` in bytes of the running step, total -1 if unknown. */
	getProgress(id: string): Promise<UnsafeObject | null>;
	/**
	 * Deletes the part files. A zip is deleted too, with what was left of
	 * unpacking it. Other targets stay: they can be the version from before.
	 */
	deleteDownload(target: string, isZip: boolean): Promise<boolean>;
	getUsableSpace(dir: string): Promise<number>;
	isNetworkMetered(): Promise<boolean>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('DownloadModule');
