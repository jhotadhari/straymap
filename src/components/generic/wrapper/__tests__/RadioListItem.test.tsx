/**
 * The item is as wide as its surroundings.
 */

/**
 * External dependencies
 */
import React from 'react';
import { StyleSheet, TouchableHighlight } from 'react-native';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import RadioListItem from '../RadioListItem';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-paper', () => ({
	useTheme: () => ({ colors: { elevation: {} }, fonts: {} }),
	Text: 'Text',
	RadioButton: 'RadioButton',
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('RadioListItem', () => {
	it('stretches instead of having a width of its own', () => {
		let renderer!: ReturnType<typeof create>;
		act(() => {
			renderer = create(
				<RadioListItem
					opt={{ key: 'a', label: 'A' }}
					onPress={jest.fn()}
				/>
			);
		});

		const style = StyleSheet.flatten(renderer.root.findByType(TouchableHighlight).props.style);
		expect(style.width).toBeUndefined();
		expect(style.alignSelf).toBe('stretch');
		act(() => renderer.unmount());
	});
});
