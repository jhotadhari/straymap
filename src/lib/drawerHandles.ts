/**
 * Singleton that bridges the drawers to code outside of React. The store only
 * knows which panel of a drawer is selected, whether a drawer is open is an
 * animation value.
 *
 * `Drawers` and `BottomDrawer` register their controls while they are mounted.
 */

export type DrawerHandleSide = 'left' | 'right' | 'bottom';

export interface DrawerHandle {
	expand: (expanded: boolean) => void;
	getIsFullyCollapsed: () => boolean;
}

type DrawerHandles = Partial<Record<DrawerHandleSide, DrawerHandle>>;

const handles: DrawerHandles = {};

export const getDrawerHandle = (side: DrawerHandleSide): DrawerHandle | null =>
	handles[side] ?? null;

/**
 * Returns the cleanup. It only removes what this call has set: a new mount can
 * register before the old one is cleaned up.
 */
export const registerDrawerHandles = (own: DrawerHandles) => {
	Object.assign(handles, own);
	return () => {
		(Object.keys(own) as DrawerHandleSide[]).forEach((side) => {
			if (handles[side] === own[side]) {
				delete handles[side];
			}
		});
	};
};
