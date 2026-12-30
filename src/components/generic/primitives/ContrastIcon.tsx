/**
 * External dependencies
 */
import { FC, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/** Around the icon, about one pixel away in each direction. */
const OFFSETS = [
	[0, -1.2],
	[0.85, -0.85],
	[1.2, 0],
	[0.85, 0.85],
	[0, 1.2],
	[-0.85, 0.85],
	[-1.2, 0],
	[-0.85, -0.85],
] as const;

/**
 * Icon with an edge in another color, so that it is visible in front of any
 * map, like the scale bar. The icons are fonts, which can't be outlined, so the
 * edge is made of copies.
 */
const ContrastIcon: FC<{
	renderIcon: (color: string, isEdge: boolean) => ReactNode;
	color: string;
	/** Undefined for no edge. */
	edgeColor?: string;
}> = ({ renderIcon, color, edgeColor }) => (
	<View>
		{edgeColor !== undefined &&
			OFFSETS.map(([translateX, translateY]) => (
				<View
					key={`${translateX},${translateY}`}
					style={[styles.edge, { transform: [{ translateX }, { translateY }] }]}
					importantForAccessibility="no-hide-descendants"
				>
					{renderIcon(edgeColor, true)}
				</View>
			))}
		{renderIcon(color, false)}
	</View>
);

const styles = StyleSheet.create({
	edge: { position: 'absolute', top: 0, left: 0 },
});

export default ContrastIcon;
