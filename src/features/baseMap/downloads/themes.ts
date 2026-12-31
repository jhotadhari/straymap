/**
 * The render themes that can be downloaded. Each has its own author, licence
 * and link, and may come from its own server.
 */

export interface ThemeSource {
	name: string;
	/** The file that a profile uses, once unpacked. */
	mainFile: string;
	author: string;
	/** The works that it is based on, with their authors. */
	basedOn?: string;
	licence: string;
	licenceUrl: string;
	/** Where to support the author or read about the theme. */
	linkUrl: string;
	/** Its profile can take the place of an untouched standard profile. */
	mayBecomeStandard?: boolean;
	/**
	 * A file from the listing of an OpenAndroMaps folder, or a fixed one
	 * elsewhere. Its server has to be declared in `onlineAccess.ts`, and so
	 * has every host that the server passes it on to (`redirectsTo`).
	 */
	file: { folder: string; name: string } | { url: string; size: number; date: string };
}

export const ELEVATE: ThemeSource = {
	name: 'Elevate',
	mainFile: 'Elevate.xml',
	author: 'Tobias Kühn, OpenAndroMaps',
	licence: 'CC BY-NC-ND 4.0',
	licenceUrl: 'https://www.openandromaps.org/en/new-licensing-model-for-openandromaps',
	linkUrl: 'https://www.openandromaps.org/projektkosten',
	mayBecomeStandard: true,
	file: { folder: 'theme', name: 'Elevate.zip' },
};

const ALTI: ThemeSource = {
	name: 'Alti',
	mainFile: 'Alti.xml',
	author: 'jhotadhari',
	basedOn: 'Elements (Tobias Kuehn), andromaps_hike (Christian Kernbeis), Desert (Bernard Mai)',
	licence: 'CC BY-NC-SA 4.0',
	licenceUrl: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
	linkUrl: 'https://github.com/jhotadhari/Alti',
	// Version 1.0.0
	file: {
		url: 'https://github.com/jhotadhari/Alti/releases/download/v1.0.0/Alti.zip',
		size: 497921,
		date: '2026-12-31T13:12',
	},
};

export const THEMES: readonly ThemeSource[] = [ELEVATE, ALTI];
