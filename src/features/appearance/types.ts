/**
 * External dependencies
 */
import { MD3Theme } from 'react-native-paper/lib/typescript/types';

/**
 * Internal dependencies
 */
import { OptionBase } from '../../types';

/**
 * How the cursor is shown in a tilted 3D map: level on the ground like a coin,
 * upright, or projected on the ground so that it follows its shape.
 */
export type CursorIn3d = 'flat' | 'upright' | 'projected';

export type CursorConfig = {
	iconSource: string;
	size: number;
	color: string;
	/** Default: flat */
	in3d?: CursorIn3d;
};

export interface ThemePropExtended extends MD3Theme {
	label?: string;
}

export interface ThemeOption extends OptionBase {
	value: ThemePropExtended;
}
