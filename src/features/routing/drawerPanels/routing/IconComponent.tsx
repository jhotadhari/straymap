/**
 * Internal dependencies
 */

import { TextStyle } from 'react-native';
import { FC } from 'react';

/**
 * Internal dependencies
 */
import IconFontGis from '../../../../components/generic/primitives/IconFontGis';
import { DRAWER_ICON_SIZE } from '../../../../constants';

const IconComponent: FC<{ color?: TextStyle['color'] }> = ({ color }) => (
	<IconFontGis
		name="polyline-pt"
		size={DRAWER_ICON_SIZE}
		style={{ color }}
	/>
);

export default IconComponent;
