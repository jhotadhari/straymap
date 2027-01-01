/**
 * External dependencies
 */
import { StyleSheet } from 'react-native';

export const sharedStyles = StyleSheet.create({
	itemsNone: { marginStart: 18, marginBottom: 35 },
	controls: {
		justifyContent: 'space-between',
		flexDirection: 'row',
		marginBottom: 25,
		marginEnd: 20,
	},
	grid: {
		marginLeft: -40, // revert paper paddingLeft 40
	},
	item: {
		justifyContent: 'space-between',
		alignItems: 'center',
		flexDirection: 'row',
		overflow: 'hidden',
		paddingStart: 24,
		paddingEnd: 14,
	},
	itemReverse: {
		justifyContent: 'space-between',
		alignItems: 'center',
		flexDirection: 'row-reverse',
		overflow: 'hidden',
		paddingStart: 12,
		paddingEnd: 24,
	},
});
