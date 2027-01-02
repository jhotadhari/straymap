/**
 * External dependencies
 */
import React, { FC, useMemo } from 'react';
import { Icon } from 'react-native-paper';
import type { IconSource } from 'react-native-paper/lib/typescript/components/Icon';

/**
 * Internal dependencies
 */
import { ButtonPropsProps, useButtonProps } from '../../../compose/useButtonProps';
import ButtonHighlight from '../primitives/ButtonHighlight';
import MenuControl, { MenuControlProps } from '../primitives/MenuControl';
import { DRAWER_ICON_SIZE } from '../../../constants';

interface Props extends Omit<MenuControlProps, 'AnchorComponent'> {
	anchorLabel?: string;
	anchorIconNested?: IconSource;
	anchorIcon?: IconSource;
	compact?: boolean;
	buttonPropsProps?: ButtonPropsProps;
	/** For an anchor button without `anchorLabel`. */
	accessibilityLabel?: string;
}

const ButtonHighlightMenuControl: FC<Props> = ({
	menuItemStyle,
	options,
	value,
	setValue,
	anchorLabel,
	anchorIconNested,
	anchorIcon,
	compact,
	buttonPropsProps,
	accessibilityLabel,
}) => {
	const { nestedIconColor, ...buttonProps } = useButtonProps(buttonPropsProps ?? {});

	const AnchorComponent = useMemo(() => {
		return ({ onPress }: { onPress: () => void }) => (
			<ButtonHighlight
				{...buttonProps}
				compact={compact}
				onPress={onPress}
				icon={anchorIcon}
				accessibilityLabel={accessibilityLabel}
			>
				{anchorIconNested && (
					<Icon
						source={anchorIconNested}
						size={DRAWER_ICON_SIZE}
						color={nestedIconColor}
					/>
				)}
				{anchorLabel}
			</ButtonHighlight>
		);
	}, [
		buttonProps,
		compact,
		anchorIcon,
		anchorIconNested,
		anchorLabel,
		nestedIconColor,
		accessibilityLabel,
	]);

	return (
		<MenuControl
			AnchorComponent={AnchorComponent}
			menuItemStyle={menuItemStyle}
			options={options}
			value={value}
			setValue={setValue}
		/>
	);
};

export default ButtonHighlightMenuControl;
