/**
 * Internal dependencies
 */
import { DrawerPanel } from '../../../drawers/types';
import LinesIcon from '../../components/LinesIcon';
import DisplayComponent from './DisplayComponent';
import { selectSelected } from '../../selectors';

export default {
	key: 'lines',
	label: 'lines.tracksRoutes',
	DisplayComponent,
	IconComponent: LinesIcon,
	// Routes on the map.
	selectIsActive: (state) => selectSelected(state).length > 0,
} as DrawerPanel;
