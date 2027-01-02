/**
 * Singleton which tells code outside of React whether a dialog is visible.
 * What a dialog holds is mostly local state, which only it knows.
 *
 * `ModalWrapper` and the date picker register while they are visible.
 */

let count = 0;

export const getIsDialogOpen = () => count > 0;

/** Returns the cleanup, which only takes back this one dialog, and only once. */
export const registerOpenDialog = () => {
	let isOpen = true;
	count++;
	return () => {
		if (isOpen) {
			isOpen = false;
			count--;
		}
	};
};
