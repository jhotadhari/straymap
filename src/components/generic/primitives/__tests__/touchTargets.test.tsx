/**
 * The buttons reach Android's minimum touch target with `hitSlop`.
 */

/**
 * External dependencies
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import ButtonHighlight from '../ButtonHighlight';
import IconButtonHighlight from '../IconButtonHighlight';
import { getHitSlop } from '../hitSlop';

jest.mock('react-native-paper', () => ({
	useTheme: () => ({ colors: { elevation: {} } }),
	Button: 'Button',
	IconButton: 'IconButton',
}));
jest.mock('react-native-paper/lib/commonjs/components/IconButton/utils', () => ({
	getIconButtonColor: () => ({ rippleColor: 'ripple' }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const propsOf = (element: React.ReactElement, type: string) => {
	let renderer!: ReturnType<typeof create>;
	act(() => {
		renderer = create(element);
	});
	const { props } = renderer.root.findByType(type as never);
	act(() => renderer.unmount());
	return props;
};

const sides = (vertical: number, horizontal = vertical) => ({
	top: vertical,
	bottom: vertical,
	left: horizontal,
	right: horizontal,
});

describe('getHitSlop', () => {
	it('fills up to 48 dp, but not over the limit', () => {
		expect(getHitSlop(34)).toBe(7);
		expect(getHitSlop(34, 4)).toBe(4);
		expect(getHitSlop(56)).toBe(0);
	});
});

describe('IconButtonHighlight', () => {
	const render = (props: object) =>
		propsOf(
			<IconButtonHighlight
				icon="cog"
				size={20}
				{...props}
			/>,
			'IconButton'
		);

	it('adds hitSlop and stops the container from clipping it', () => {
		const props = render({});
		expect(props.hitSlop).toEqual(sides(6));
		expect(StyleSheet.flatten(props.style).overflow).toBe('visible');
		// The ripple stays as big as the button.
		expect(props.background.radius).toBe(18);
	});

	it('measures inside the border of an outlined button', () => {
		expect(render({ mode: 'outlined' }).hitSlop).toEqual(sides(7));
	});

	it('adds nothing to the sides with a negative margin', () => {
		expect(render({ style: { marginHorizontal: -2 } }).hitSlop).toEqual(sides(6, 0));
	});
});

describe('ButtonHighlight', () => {
	const render = (props: object) =>
		propsOf(<ButtonHighlight {...props}>label</ButtonHighlight>, 'Button');

	it('derives hitSlop from the height of the label', () => {
		expect(render({}).hitSlop).toBe(5);
		expect(render({ mode: 'outlined' }).hitSlop).toBe(4);
		expect(render({ mode: 'outlined', contentStyle: [{ marginVertical: -2 }] }).hitSlop).toBe(
			6
		);
	});
});
