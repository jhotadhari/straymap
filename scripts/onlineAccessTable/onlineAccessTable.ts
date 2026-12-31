/**
 * External dependencies
 */
import fs from 'fs';
import path from 'path';
import { globSync } from 'glob';
import { get } from 'lodash-es';

/**
 * Internal dependencies
 */
import {
	buildPrivacyTable,
	replacePrivacyTable,
} from '../../src/features/onlineAccess/privacyTable';
import type { OnlineAccessEntry } from '../../src/features/onlineAccess/types';

const root = path.resolve(__dirname, '../..');

const findFiles = (pattern: string) => globSync(pattern, { cwd: root, absolute: true }).sort();

export const onlineAccessTable = () => {
	// The app has the texts of a feature under its name.
	const texts = Object.fromEntries(
		findFiles('src/features/*/assets/i18n/en.json').map((file) => [
			path.relative(path.join(root, 'src/features'), file).split(path.sep)[0],
			JSON.parse(fs.readFileSync(file, 'utf8')),
		])
	);
	const t = (key: string): string => {
		const text = get(texts, key);
		if ('string' !== typeof text) {
			throw new Error(`Missing translation: ${key}`);
		}
		return text;
	};
	const entries: OnlineAccessEntry[] = findFiles('src/features/*/onlineAccess.ts').flatMap(
		(file) => require(file).default
	);

	const privacyPath = path.join(root, 'PRIVACY.md');
	const markdown = fs.readFileSync(privacyPath, 'utf8');
	fs.writeFileSync(privacyPath, replacePrivacyTable(markdown, buildPrivacyTable(entries, t)));
};
