/**
 * External dependencies
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';
import type { UnsafeObject } from 'react-native/Libraries/Types/CodegenTypes';

interface Spec extends TurboModule {
	getInfo(
		navDir: string,
		extensions: Array<string> | null,
		recursive: boolean,
		stopOnFirstMatch?: boolean | null,
		maxDepth?: number | null
	): Promise<UnsafeObject>;
	listFilePaths(
		dir: string,
		extensions: Array<string> | null,
		recursive: boolean
	): Promise<Array<string>>;
	/**
	 * Only path and size of the files, `{ paths, sizes }`, also in subfolders.
	 * Much lighter than getInfo, for folders with thousands of files.
	 */
	listFileSizes(dir: string, extensions: Array<string>): Promise<UnsafeObject>;
	/** How many files the running listFileSizes has found. */
	getListedCount(): Promise<number>;
	deleteDir(path: string): Promise<boolean>;
	deleteFile(path: string): Promise<boolean>;
	renameFile(oldPath: string, newPath: string): Promise<boolean>;
	copyFile(sourcePath: string, destPath: string): Promise<boolean>;
	getCacheInfo(): Promise<UnsafeObject>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('FsModule');
