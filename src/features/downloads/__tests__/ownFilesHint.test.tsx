/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import OwnFilesHint from '../components/OwnFilesHint';
import { getFolder } from '../storage';

jest.mock('react-native-paper', () => ({ Text: 'Text' }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const INTERNAL = '/storage/emulated/0/Android/media/app';
const SD = '/storage/1234-ABCD/Android/media/app';

describe('OwnFilesHint', () => {
	it('names the folder, and it can be selected', () => {
		let renderer!: ReturnType<typeof create>;
		act(() => {
			renderer = create(
				<OwnFilesHint
					folder={`${INTERNAL}/mapfiles`}
					text="downloads.ownFiles"
				/>
			);
		});
		const texts = renderer.root.findAllByType('Text' as never).map((n) => n.props);

		expect(texts.map(({ children }) => children)).toEqual([
			'downloads.ownFiles',
			`${INTERNAL}/mapfiles`,
		]);
		expect(texts[1]!.selectable).toBe(true);
		act(() => renderer.unmount());
	});

	it('is the folder of the storage that downloads go to', () => {
		expect(getFolder([INTERNAL], 'mapfiles')).toBe(`${INTERNAL}/mapfiles`);
		expect(getFolder([INTERNAL, SD], 'mapstyles', SD)).toBe(`${SD}/mapstyles`);
		// Nothing chosen yet: the internal one.
		expect(getFolder([INTERNAL, SD], 'mapfiles')).toBe(`${INTERNAL}/mapfiles`);
		expect(getFolder([], 'mapfiles')).toBeUndefined();
	});
});
