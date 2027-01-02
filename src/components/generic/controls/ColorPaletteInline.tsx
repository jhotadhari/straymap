/**
 * External dependencies
 */
import { FC } from 'react';
import { Pressable, View, StyleSheet, ViewProps } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import { PALETTE_COLORS, PALETTE_COLOR_NAME_KEYS } from '../../../constants';
import { getHitSlop } from '../primitives/hitSlop';

const ColorPaletteInline: FC<{
	selectedColor: string;
	style?: ViewProps['style'];
	onSelect: (color: string) => void;
}> = ({ selectedColor, onSelect, style }) => {
	const { t } = useTranslation();
	return (
		<View style={[styles.colorRow, style]}>
			{PALETTE_COLORS.map((tc) => {
				const isSelected = selectedColor === tc.bg;
				return (
					<Pressable
						key={tc.bg}
						onPress={() => onSelect(tc.bg)}
						accessibilityLabel={t(PALETTE_COLOR_NAME_KEYS[tc.bg])}
						accessibilityState={{ selected: isSelected }}
						hitSlop={swatchHitSlop}
						style={[
							styles.swatchRing,
							isSelected && {
								borderColor: tc.border,
							},
						]}
					>
						<View
							style={[
								styles.colorSwatch,
								{ backgroundColor: tc.bg },
							]}
						/>
					</Pressable>
				);
			})}
		</View>
	);
};

const SWATCH_SIZE = 24;
const RING_PADDING = 3;
const RING_BORDER = 2;

const styles = StyleSheet.create({
	colorRow: {
		flexDirection: 'row',
		flexWrap: 'wrap',
		gap: 8,
		marginVertical: 4,
	},
	swatchRing: {
		padding: RING_PADDING,
		borderRadius: SWATCH_SIZE / 2 + RING_PADDING + RING_BORDER,
		borderWidth: RING_BORDER,
		borderColor: 'transparent',
	},
	colorSwatch: {
		borderRadius: SWATCH_SIZE / 2,
		height: SWATCH_SIZE,
		width: SWATCH_SIZE,
	},
});

// The gap is the same between swatches and between rows.
const swatchHitSlop = getHitSlop(
	SWATCH_SIZE + 2 * (RING_PADDING + RING_BORDER),
	styles.colorRow.gap / 2
);

export default ColorPaletteInline;
