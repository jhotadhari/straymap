/**
 * The commands `open` and `close`, and `ui` of the answers: which pages and
 * drawers are open.
 */

/**
 * Internal dependencies
 */
import type { AppStore, RootState } from '../store/store';
import type { DrawerHandle, DrawerHandleSide } from '../lib/drawerHandles';
import { setUiItemKeys } from '../features/ui/slice';
import { setSelectedKey } from '../features/drawers/slice';
import { SETTINGS_HANDLE_KEY } from '../features/drawers/constants';
import { setActiveKey } from '../features/bottomDrawer/slice';

/** Time for React to show a changed stack of pages. */
const PAGE_SETTLE_MS = 300;
/** How often and how long to look whether a drawer has moved. */
const DRAWER_SETTLE_MS = 100;
const DRAWER_SETTLE_CHECKS = 10;

const SIDES: DrawerHandleSide[] = [
	'left',
	'right',
	'bottom',
];

export interface UiContext {
	store: Pick<AppStore, 'getState' | 'dispatch'>;
	wait: (ms: number) => Promise<void>;
	getDrawer: (side: DrawerHandleSide) => DrawerHandle | null;
	/** Whether a dialog is visible. */
	getIsDialogOpen: () => boolean;
	/** Keys of all registered pages. */
	getPageKeys: () => string[];
	/** Keys of all registered panels of the side drawers. */
	getPanelKeys: () => string[];
	/** Keys of the tabs which the bottom drawer has now. */
	getTabKeys: (state: RootState) => string[];
}

type Params = Record<string, string>;
type Answer = (data: object) => void;

const IMPORT_REASON =
	'leaving it stops a running import, and commands cannot tell whether one runs';

/**
 * Every page which was checked: true when commands may open and leave it, or
 * why not. A page which is not here is refused. Check whether opening and
 * leaving it write something, go online, lose or end something, or whether it
 * needs something else first. Then add it.
 */
export const PAGES: Record<string, true | string> = {
	about: true,
	dashboard: true,
	database: true,
	downloads: true,
	drawers: true,
	general: true,
	linesBrowser: true,
	location: true,
	maps: true,
	onlineAccess: true,
	settings: true,
	tagEdit: true,
	chartFullscreen: 'it shows the chart of a line, which is picked in the app first',
	import: IMPORT_REASON,
};

/** Pages which commands don't open, but may leave. */
const LEFT_ANYWAY = ['chartFullscreen'];

const whyNot = (key: string) => {
	const checked = Object.prototype.hasOwnProperty.call(PAGES, key) ? PAGES[key] : undefined;
	return true === checked ? null : (checked ?? 'not checked yet');
};

/**
 * The page "maps" saves when it is left, and the drawer panel "maps" has the
 * same dialogs. Without changes leaving the page writes the settings as they
 * are, with changes it would save what the user edits.
 */
const hasUnsavedMapEdits = ({ baseMap }: RootState) =>
	[
		baseMap.layersTemp,
		baseMap.layerTemp,
		baseMap.mapsforgeProfilesTemp,
		baseMap.mapsforgeProfileTemp,
	].some((value) => undefined !== value && null !== value);

const oneOf = (keys: string[]) => (keys.length ? `one of ${keys.join(', ')}` : 'nothing yet');

export const createUiCommands = ({
	store,
	wait,
	getDrawer,
	getIsDialogOpen,
	getPageKeys,
	getPanelKeys,
	getTabKeys,
}: UiContext) => {
	const readDrawer = (side: DrawerHandleSide, selected?: string) => {
		const handle = getDrawer(side);
		return {
			selected: selected ?? null,
			isOpen: !!handle && !handle.getIsFullyCollapsed(),
		};
	};

	const readUi = () => {
		const { ui, drawers, bottomDrawer } = store.getState();
		return {
			pages: ui.uiItemKeys,
			drawers: {
				left: readDrawer('left', drawers.selectedKeyLeft),
				right: readDrawer('right', drawers.selectedKeyRight),
				bottom: readDrawer('bottom', bottomDrawer.activeKey),
			},
			busy: ui.busyKeys,
			isDialogOpen: getIsDialogOpen(),
		};
	};

	/** Throws when commands must not open or close anything now. */
	const checkMayChange = () => {
		// It may hold changes which only it knows.
		if (getIsDialogOpen()) {
			throw new Error('a dialog is open, close it first with the back key or its button');
		}
		if (hasUnsavedMapEdits(store.getState())) {
			throw new Error('there are unsaved changes to the maps, save or drop them first');
		}
	};

	/** Throws when the stack of pages must not change like this. */
	const checkPages = (next: string[]) => {
		const current = store.getState().ui.uiItemKeys;
		const left = current.filter((key) => !next.includes(key));
		left.forEach((key) => {
			const reason = LEFT_ANYWAY.includes(key) ? null : whyNot(key);
			if (reason) {
				throw new Error(`commands don't leave the page ${key}: ${reason}`);
			}
		});
	};

	const setPages = async (next: string[]) => {
		const current = store.getState().ui.uiItemKeys;
		if (current.length === next.length && current.every((key, i) => key === next[i])) {
			return;
		}
		store.dispatch(setUiItemKeys(next));
		await wait(PAGE_SETTLE_MS);
	};

	const requireDrawer = (side: DrawerHandleSide) => {
		const handle = getDrawer(side);
		if (!handle) {
			throw new Error(`the drawer ${side} is not there yet`);
		}
		return handle;
	};

	/** Moves a drawer and waits until it is there. */
	const moveDrawer = async (side: DrawerHandleSide, isOpen: boolean) => {
		requireDrawer(side).expand(isOpen);
		for (let check = 0; check < DRAWER_SETTLE_CHECKS; check++) {
			await wait(DRAWER_SETTLE_MS);
			if (requireDrawer(side).getIsFullyCollapsed() !== isOpen) {
				return;
			}
		}
		throw new Error(`the drawer ${side} did not ${isOpen ? 'open' : 'close'}`);
	};

	/**
	 * Answers with `before` and `ui`. Also when it fails: part of it may be done
	 * by then.
	 */
	const change = async (before: object, answer: Answer, task: () => Promise<void>) => {
		try {
			await task();
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			answer({ ok: false, error: message, before, ui: readUi() });
			return;
		}
		answer({ ok: true, before, ui: readUi() });
	};

	const open = async (params: Params, answer: Answer) => {
		const names = Object.keys(params).filter((name) => 'n' !== name);
		const [kind] = names;
		if (
			1 !== names.length ||
			![
				'page',
				'drawer',
				'bottom',
			].includes(kind!)
		) {
			throw new Error('open needs one of page, drawer, bottom');
		}
		const key = params[kind!]!;
		checkMayChange();
		const before = readUi();

		if ('page' === kind) {
			const keys = getPageKeys();
			if (!keys.includes(key)) {
				const valid = keys.filter((name) => !whyNot(name));
				throw new Error(`unknown page, page has to be ${oneOf(valid)}`);
			}
			const reason = whyNot(key);
			if (reason) {
				throw new Error(`commands don't open the page ${key}: ${reason}`);
			}
			checkPages([key]);
			await change(before, answer, () => setPages([key]));
		} else if ('drawer' === kind) {
			const { itemKeysLeft, itemKeysRight } = store.getState().drawers;
			const panels = getPanelKeys().filter((name) => SETTINGS_HANDLE_KEY !== name);
			const side = itemKeysLeft.includes(key)
				? 'left'
				: itemKeysRight.includes(key)
					? 'right'
					: null;
			if (SETTINGS_HANDLE_KEY === key) {
				throw new Error(`${key} is a button on the drawer, not a panel`);
			}
			if (!panels.includes(key)) {
				const valid = panels.filter(
					(name) => itemKeysLeft.includes(name) || itemKeysRight.includes(name)
				);
				throw new Error(`unknown panel, drawer has to be ${oneOf(valid)}`);
			}
			if (!side) {
				throw new Error(`the panel ${key} is on no side`);
			}
			requireDrawer(side);
			checkPages([]);
			await change(before, answer, async () => {
				// Drawers are hidden while a page is open.
				await setPages([]);
				store.dispatch(setSelectedKey({ side, selectedKey: key }));
				await moveDrawer(side, true);
			});
		} else {
			const tabs = getTabKeys(store.getState());
			if (!tabs.includes(key)) {
				throw new Error(`unknown tab, bottom has to be ${oneOf(tabs)}`);
			}
			requireDrawer('bottom');
			checkPages([]);
			await change(before, answer, async () => {
				await setPages([]);
				store.dispatch(setActiveKey(key));
				await moveDrawer('bottom', true);
			});
		}
	};

	const close = async (params: Params, answer: Answer) => {
		const names = Object.keys(params).filter((name) => 'n' !== name);
		if (names.some((name) => 'drawer' !== name)) {
			throw new Error('close takes nothing or drawer');
		}
		checkMayChange();
		const before = readUi();
		if (names.length) {
			const side = SIDES.find((name) => name === params.drawer);
			if (!side) {
				throw new Error(`drawer has to be ${oneOf(SIDES)}`);
			}
			requireDrawer(side);
			await change(before, answer, () => moveDrawer(side, false));
		} else {
			checkPages([]);
			await change(before, answer, () => setPages([]));
		}
	};

	return { readUi, open, close };
};
