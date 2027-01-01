/**
 * Internal dependencies
 */
import { DrawerPanel } from '../../../drawers/types';
import DisplayComponent from './DisplayComponent';
import IconComponent from './IconComponent';
import { selectIsRouting } from '../../selectors';

export default {
	key: 'routing',
	label: 'routing.routePlanning',
	DisplayComponent,
	IconComponent,
	// A route is being planned. The value is the route's id or false.
	selectIsActive: (state) => selectIsRouting(state) !== false,
} as DrawerPanel;
