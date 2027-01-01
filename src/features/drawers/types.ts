/**
 * External dependencies
 */
import { Dispatch, ElementType, SetStateAction } from 'react';
import { TextStyle } from 'react-native';
import { ComposedGesture, GestureType } from 'react-native-gesture-handler';
import { SharedValue } from 'react-native-reanimated';

/**
 * Internal dependencies
 */
import type { RootState } from '../../store/store';

export type DrawerSide = 'left' | 'right' | 'available';

export type DrawerState = {
	showContent: boolean;
	gesture: ComposedGesture | GestureType;
	animatedStyles: any;
	side: string;
	drawerWidth: number;
	outerWidth: number;
	expand: (expanded: number | boolean) => void;
	getIsFullyCollapsed: () => boolean;
};

export interface DrawerPanel {
	key?: string;
	label?: string;
	iconSource?: string;
	/** Whether something of this panel is going on: its handle's icon gets the active color. */
	selectIsActive?: (state: RootState) => boolean;
	DisplayComponentScroll?: ElementType<{
		scrollEnabled: boolean;
		setScrollEnabled: Dispatch<SetStateAction<boolean>>;
	}>;
	DisplayComponent?: ElementType;
	IconComponent?: ElementType<{
		color?: TextStyle['color'];
		size?: number;
		/** Drawn behind the icon as its edge: use {@link color} in any case. */
		isEdge?: boolean;
	}>;
}

export interface DrawerProps extends DrawerState {
	height: number;
	setModalVisible: Dispatch<SetStateAction<boolean>>;
}

export interface DrawerControl {
	translationX: SharedValue<number>;
	getIsFullyCollapsed: DrawerState['getIsFullyCollapsed'];
	expand: DrawerState['expand'];
}

export interface DrawerControls {
	left: DrawerControl;
	right: DrawerControl;
}
