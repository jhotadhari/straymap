/**
 * The button shows only an icon, so a screen reader needs a name for it.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import InfoButton from '../InfoButton';

const mockTexts: { [key: string]: string } = {
	whatIs: 'What is "%s"?',
	moreInformation: 'More information',
	attribution: 'Map data attribution',
};
// A translated `labelPattern` is no key, so `t` returns it unchanged, as i18next does.
jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => mockTexts[key] ?? key }),
}));
jest.mock('../InfoWrapper', () => 'InfoWrapper');
jest.mock('../../primitives/IconButtonHighlight', () => 'IconButtonHighlight');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const nameOf = (props: { label?: string; labelPattern?: string }) => {
	let renderer!: ReturnType<typeof create>;
	act(() => {
		renderer = create(
			<InfoButton
				{...props}
				buttonProps={{ icon: 'information-outline' }}
			/>
		);
	});
	const name = renderer.root.findByType('IconButtonHighlight' as never).props.accessibilityLabel;
	act(() => renderer.unmount());
	return name;
};

describe('InfoButton', () => {
	it('is named like the heading of its dialog', () => {
		expect(nameOf({ label: 'Layers' })).toBe('What is "Layers"?');
		expect(nameOf({ labelPattern: 'Map data attribution' })).toBe('Map data attribution');
	});

	it('has a general name without a label', () => {
		expect(nameOf({})).toBe('More information');
		expect(nameOf({ label: '' })).toBe('More information');
	});
});
