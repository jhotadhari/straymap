/**
 * External dependencies
 */
import { TFunction } from 'i18next';
import { sprintf } from 'sprintf-js';

export interface InfoTitleProps {
	label?: string;
	labelPattern?: string;
	headerPlural?: boolean;
}

/**
 * The heading of the Info dialog.
 */
export const getInfoTitle = (
	t: TFunction,
	{ label, labelPattern = 'whatIs', headerPlural = false }: InfoTitleProps
): string => sprintf(t(labelPattern, { count: headerPlural ? 0 : 1 }), label || '');

/**
 * The name of a button which opens the Info dialog: its heading, unless that needs a label and
 * there is none.
 */
export const getInfoButtonName = (t: TFunction, props: InfoTitleProps): string => {
	const { label, labelPattern = 'whatIs', headerPlural = false } = props;
	const needsLabel = t(labelPattern, { count: headerPlural ? 0 : 1 }).includes('%s');
	return !label && needsLabel ? t('moreInformation') : getInfoTitle(t, props);
};
