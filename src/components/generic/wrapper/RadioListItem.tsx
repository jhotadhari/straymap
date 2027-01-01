/**
 * External dependencies
 */
import { memo, ReactNode, useMemo } from 'react';
import { StyleSheet, TextProps, TouchableHighlight, View, ViewStyle } from 'react-native';
import { Text, useTheme, RadioButton } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import { OptionBase } from '../../../types';

const space = 6;

const RadioListItem = ({
	opt,
	onPress,
	labelExtractor,
	descExtractor,
	labelNode,
	labelStyle,
	descStyle,
	status = 'unchecked',
	radioAlign = 'right',
	disabled = false,
	translateLabel,
	translateDesc,
}: {
	opt: OptionBase;
	onPress: () => void;
	labelExtractor?: (opt: OptionBase) => string | null;
	descExtractor?: (opt: OptionBase) => string | null;
	labelNode?: ReactNode;
	labelStyle?: TextProps['style'];
	descStyle?: TextProps['style'];
	status?: 'unchecked' | 'checked';
	radioAlign?: 'left' | 'right';
	disabled?: boolean;
	translateLabel?: boolean;
	translateDesc?: boolean;
}) => {
	const { t } = useTranslation();
	const theme = useTheme();
	const label = !labelNode && labelExtractor ? labelExtractor(opt) : null;
	const desc = descExtractor ? descExtractor(opt) : null;

	const styleTouchable = useMemo(
		() => [
			styles.touchable,
			{ borderRadius: theme.roundness },
		],
		[theme]
	);

	const styleRow: ViewStyle[] = useMemo(
		() => [
			styles.row,
			{ justifyContent: 'right' === radioAlign ? 'space-between' : 'flex-start' },
		],
		[radioAlign]
	);

	// Either way the label gives way, so that the radio button stays in the row.
	const styleLabelWrap = 'right' === radioAlign ? styles.labelWrapGrow : styles.labelShrink;

	const styleLabel = useMemo(
		() => [
			theme.fonts.bodyLarge,
			styles.labelShrink,
			labelStyle,
		],
		[theme, labelStyle]
	);

	const styleDesc = useMemo(
		() => [
			theme.fonts.bodySmall,
			{ color: theme.colors.onSurfaceVariant, opacity: 0.7 },
			descStyle,
		],
		[theme, descStyle]
	);

	return (
		<TouchableHighlight
			key={opt.key}
			onPress={disabled ? undefined : onPress}
			underlayColor={disabled ? 'transparent' : theme.colors.elevation.level3}
			style={styleTouchable}
		>
			<View style={styleRow}>
				<View style={styleLabelWrap}>
					{labelNode}
					{label && <Text style={styleLabel}>{translateLabel ? t(label) : label}</Text>}
					{desc && <Text style={styleDesc}>{translateDesc ? t(desc) : desc}</Text>}
				</View>
				<RadioButton
					value={opt.key}
					onPress={disabled ? undefined : onPress}
					status={status}
					disabled={disabled}
				/>
			</View>
		</TouchableHighlight>
	);
};

const styles = StyleSheet.create({
	touchable: {
		alignSelf: 'stretch',
		padding: space,
		// Lines the content up with the surroundings.
		marginStart: -space,
		marginEnd: -space,
	},
	row: {
		alignItems: 'center',
		flexDirection: 'row',
	},
	labelWrapGrow: {
		flex: 1,
	},
	labelShrink: {
		flexShrink: 1,
	},
});

export default memo(RadioListItem);
