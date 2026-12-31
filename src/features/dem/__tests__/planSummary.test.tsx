/**
 * What is shown before elevation files are downloaded.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import DemPlanSummary from '../components/DemPlanSummary';

jest.mock('react-native-paper', () => ({ Text: 'Text' }));
jest.mock('../../../components/generic/primitives/ButtonHighlight', () => 'ButtonHighlight');
jest.mock('../../../compose/useButtonProps', () => ({ useButtonProps: () => ({}) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const render = (missing: number, isVisibleArea: boolean) => {
	let renderer!: ReturnType<typeof create>;
	act(() => {
		renderer = create(
			<DemPlanSummary
				plan={{
					present: { tiles: [], bytes: 0 },
					missing: {
						tiles: Array(missing).fill({ tile: 'N00E000', size: 1 }),
						bytes: missing,
					},
				}}
				isVisibleArea={isVisibleArea}
				onDownload={() => {}}
			/>
		);
	});
	const texts = renderer.root.findAllByType('Text' as never).map((n) => n.props.children);
	const buttons = renderer.root.findAllByType('ButtonHighlight' as never);
	return { texts, isDisabled: buttons[0]?.props.disabled, buttons: buttons.length };
};

describe('DemPlanSummary', () => {
	it('allows the start up to 500 tiles', () => {
		const { isDisabled, texts } = render(500, true);
		expect(isDisabled).toBe(false);
		expect(texts.join()).not.toContain('tooLarge');
	});

	it.each([
		[true, 'dem.tooLargeVisible'],
		[false, 'dem.tooLargeMaps'],
	])('says above that what to do (visible area: %s)', (isVisibleArea, text) => {
		const { isDisabled, texts } = render(501, isVisibleArea);
		expect(isDisabled).toBe(true);
		expect(texts).toContain(text);
	});

	it('has no button when nothing is missing', () => {
		expect(render(0, true).buttons).toBe(0);
	});
});
