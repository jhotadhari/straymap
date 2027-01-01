/**
 * Internal dependencies
 */
import { PaletteColor } from './types';
import { AbsPath } from './features/dirs/types';

export const LABEL_WIDTH = 8 * 13;

export const MODAL_WIDTH_FACTOR = 0.8;

export const MODAL_PADDING = 16;

export const OPACITY_DISABLED = 0.5;

export const MAP_ANIMATION_PADDING_PX = 64;

/**
 * Shared empty array for optional array props (dirs, extensions) so
 * memoized controls can bail out on the stable reference. Never
 * mutate: push/splice would corrupt every consumer at once.
 */
export const EMPTY_STRING_ARRAY = Object.freeze([]) as unknown as AbsPath[];

/**
 * Icon sizes used across the app.
 * DRAWER_ICON_SIZE (25) is the standard for list rows, table rows,
 * drawer handles, and most interactive controls.
 * DASHBOARD_ICON_SIZE (24) is slightly smaller for the dashboard
 * control panel where space is tighter.
 */
export const DRAWER_ICON_SIZE = 25;
export const DASHBOARD_ICON_SIZE = 24; // Same like List.Icon size
export const BUTTON_ICON_SIZE = 18; // See iconSize in node_modules/react-native-paper/src/components/Button/Button.tsx
export const POPOVER_MENU_ITEM_ICON_SIZE = 24;

/**
 * 10-colour palette with matching foreground/border tones.
 * Hues mostly spaced 45° apart around the colour wheel, all at 100% HSL
 * saturation. Background lightness is 48 % except yellow which uses 55 %
 * for full brightness. Borders use the same hue/saturation at 34 %
 * lightness (yellow border at 36 %).
 */
export const PALETTE_COLORS: PaletteColor[] = [
	{ bg: '#F50000', fg: '#FFFFFF', border: '#AD0000' }, // red        (0°)
	{ bg: '#F5B800', fg: '#1A1A1A', border: '#AD8200' }, // orange     (45°)
	{ bg: '#FFF71A', fg: '#1A1A1A', border: '#B6B000' }, // yellow     (58°) 55% light
	{ bg: '#7AF500', fg: '#1A1A1A', border: '#57AD00' }, // chartreuse (90°)
	{ bg: '#00F53D', fg: '#1A1A1A', border: '#00AD2B' }, // lime-green (135°)
	{ bg: '#00F5B8', fg: '#1A1A1A', border: '#00AD82' }, // teal       (165°)
	{ bg: '#00F5F5', fg: '#1A1A1A', border: '#00ADAD' }, // cyan       (180°)
	{ bg: '#003DF5', fg: '#FFFFFF', border: '#002BAD' }, // blue       (225°)
	{ bg: '#7A00F5', fg: '#FFFFFF', border: '#5700AD' }, // violet     (270°)
	{ bg: '#F500B8', fg: '#FFFFFF', border: '#AD0082' }, // pink       (315°)
];

/**
 * The names of `PALETTE_COLORS` for screen readers, as translation keys.
 */
export const PALETTE_COLOR_NAME_KEYS: { [bg: string]: string } = {
	'#F50000': 'a11y.color.red',
	'#F5B800': 'a11y.color.orange',
	'#FFF71A': 'a11y.color.yellow',
	'#7AF500': 'a11y.color.lightGreen',
	'#00F53D': 'a11y.color.green',
	'#00F5B8': 'a11y.color.turquoise',
	'#00F5F5': 'a11y.color.cyan',
	'#003DF5': 'a11y.color.blue',
	'#7A00F5': 'a11y.color.violet',
	'#F500B8': 'a11y.color.pink',
};

/**
 * The app's single "recorded line" red — the default colour of the
 * system 'recorded' tag and of every recording indicator (GNSS direction
 * marker, etc.) so all recording reds match.
 */
export const RECORDED_LINE_COLOR = '#e53935';
