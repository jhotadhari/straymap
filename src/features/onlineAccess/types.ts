/**
 * One thing a feature does online. Every feature declares its entries in its
 * `onlineAccess.ts`; the page "Online access" and the table in PRIVACY.md are
 * made from them.
 *
 * The files with the entries are also read by a script outside of the app, so
 * they may only import types.
 */
export interface OnlineAccessEntry {
	key: string;
	/** i18n key: what it is for. */
	purpose: string;
	/** Host name, or null when the user chooses the server. */
	server: string | null;
	/** Other hosts that the server may pass a download on to. */
	redirectsTo?: string[];
	/** Only after a tap, or again and again while something is switched on. */
	when: 'tap' | 'whileOn';
	/** i18n key: what is sent besides the IP address. */
	sends: string;
}
