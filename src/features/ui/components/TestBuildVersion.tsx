/**
 * External dependencies
 */
import { FC } from 'react';
import { Text } from 'react-native-paper';

/**
 * Internal dependencies
 */
import packageJson from '../../../../package.json';
import { getVersionSuffix } from '../../../lib/buildInfo';

/** So that nobody takes a test build for a release. Normal builds show nothing. */
const TestBuildVersion: FC = () => {
	const suffix = getVersionSuffix();
	return suffix ? <Text>Version {packageJson.version + suffix}</Text> : null;
};

export default TestBuildVersion;
