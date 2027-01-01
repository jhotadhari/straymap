/** Android's minimum size of a touch target, in dp. */
export const MIN_TOUCH_TARGET = 48;

/**
 * The `hitSlop` per side which brings a touch target of `size` dp to the
 * minimum. `maxSlop` is for neighbours: half the gap to the next one, so that
 * their touch areas don't overlap.
 *
 * On Android `hitSlop` does nothing beyond a parent with `overflow: 'hidden'`.
 */
export const getHitSlop = (size: number, maxSlop: number = Infinity) =>
	Math.max(0, Math.min((MIN_TOUCH_TARGET - size) / 2, maxSlop));
