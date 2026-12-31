/**
 * What happens after a tap on a download: nothing, a question, or the start.
 */

/**
 * Internal dependencies
 */
import { getWarnings, resolveVolume, Warnings } from './storage';

export interface VolumeSpace {
	volume: string;
	freeBytes: number;
}

export type DownloadPlan =
	| { type: 'blocked' }
	| { type: 'chooseVolume'; volumes: VolumeSpace[] }
	| { type: 'confirm'; volume: string; warnings: Warnings; freeBytes: number }
	| { type: 'start'; volume: string };

export const planDownload = async (
	neededBytes: number,
	{
		neverGoOnline,
		volumes,
		chosenVolume,
		getFreeBytes,
		isMetered,
	}: {
		neverGoOnline: boolean;
		volumes: string[];
		chosenVolume?: string;
		getFreeBytes: (volume: string) => Promise<number>;
		isMetered: () => Promise<boolean>;
	}
): Promise<DownloadPlan> => {
	if (neverGoOnline) {
		return { type: 'blocked' };
	}
	const volume = resolveVolume(volumes, chosenVolume);
	if (!volume) {
		return {
			type: 'chooseVolume',
			volumes: await Promise.all(
				volumes.map(async (v) => ({ volume: v, freeBytes: await getFreeBytes(v) }))
			),
		};
	}
	const freeBytes = await getFreeBytes(volume);
	const warnings = getWarnings(neededBytes, freeBytes, await isMetered());
	return warnings.isMetered || warnings.isSpaceShort
		? { type: 'confirm', volume, warnings, freeBytes }
		: { type: 'start', volume };
};
