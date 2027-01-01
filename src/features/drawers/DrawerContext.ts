/**
 * External dependencies
 */
import { createContext } from 'react';

/**
 * Internal dependencies
 */

export type DrawerContextType = {
	side: string;
	selectedItemKey?: string;
	width: number;
	height: number;
	getIsFullyCollapsed: () => boolean;
	setSelectedItemKey: (newSelectedKey?: string) => void;
	expand: (expanded: number | boolean) => void;
};

const DrawerContext = createContext<DrawerContextType>({
	side: '',
	selectedItemKey: undefined,
	width: 0,
	height: 0,
	getIsFullyCollapsed: () => true,
	setSelectedItemKey: (_newSelectedKey?: string) => {},
	expand: (_expanded: number | boolean) => {},
});

export default DrawerContext;
