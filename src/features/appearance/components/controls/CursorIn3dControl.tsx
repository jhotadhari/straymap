/**
 * External dependencies
 */
import React, { FC, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import OptionMenuRowControl from '../../../../components/generic/controls/OptionMenuRowControl';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import { OptionBase } from '../../../../types';
import { selectCursor } from '../../selectors';
import { setCursor } from '../../slice';
import { CursorIn3d } from '../../types';

const options: (OptionBase & { key: CursorIn3d })[] = [
	{ key: 'flat', label: 'appearance.cursorIn3d.flat' },
	{ key: 'upright', label: 'appearance.cursorIn3d.upright' },
	{ key: 'projected', label: 'appearance.cursorIn3d.projected' },
];

const CursorIn3dControl: FC = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const in3d = useAppSelector(selectCursor)?.in3d ?? 'flat';

	const handleUpdate = useCallback(
		(value: string) =>
			dispatch(setCursor((cursor) => ({ ...cursor, in3d: value as CursorIn3d }))),
		[dispatch]
	);

	return (
		<OptionMenuRowControl
			label={t('appearance.cursorIn3d.label')}
			options={options}
			value={in3d}
			onUpdate={handleUpdate}
			Info={t('appearance.hint.center.in3d')}
		/>
	);
};

export default CursorIn3dControl;
