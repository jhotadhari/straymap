/**
 * A test build says on the About page that it is one.
 */

/**
 * External dependencies
 */
import React from 'react';
import { act, create } from 'react-test-renderer';

/**
 * Internal dependencies
 */
import TestBuildVersion from '../components/TestBuildVersion';
import { setVersionSuffix } from '../../../lib/buildInfo';
import packageJson from '../../../../package.json';

jest.mock('react-native-paper', () => ({ Text: 'Text' }));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const render = async () => {
	let renderer: ReturnType<typeof create>;
	await act(async () => {
		renderer = create(<TestBuildVersion />);
	});
	return renderer!.toJSON() as { children: string[] } | null;
};

it('shows nothing in a normal build', async () => {
	expect(await render()).toBeNull();
});

it('shows the version with its suffix in a test build', async () => {
	setVersionSuffix('-test');
	expect((await render())?.children.join('')).toBe(`Version ${packageJson.version}-test`);
});
