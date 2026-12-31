/**
 * External dependencies
 */
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { get } from 'lodash-es';

/**
 * Internal dependencies
 */
import HgtSourceRowControl from '../../../general/components/controls/HgtSourceRowControl';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import { selectHgtDirPath } from '../../selectors';
import { setHgtDirPath } from '../../slice';
import { selectAppDirs } from '../../../dirs/selectors';
import { EMPTY_STRING_ARRAY } from '../../../../constants';
import DemDownloadButton from '../../../dem/components/DemDownloadButton';

/** The elevation files of the whole app. Layers for hillshading can have their own. */
const HgtControl = () => {
	const { t } = useTranslation();

	const appDirs = useAppSelector(selectAppDirs);

	const dispatch = useAppDispatch();

	const hgtDirPath = useAppSelector(selectHgtDirPath);

	const handleSetHgtDirPath = useCallback(
		(options: object) => {
			dispatch(setHgtDirPath(get(options, 'hgtDirPath') || undefined));
		},
		[dispatch]
	);

	// Here, to stay open when the row is created again
	const [isModalVisible, setIsModalVisible] = useState(false);

	const hgtOptions = useMemo(() => ({ hgtDirPath }), [hgtDirPath]);

	return (
		<View>
			<HgtSourceRowControl
				// The row keeps what was selected. The controls of the layers can
				// change it, too.
				key={hgtDirPath ?? ''}
				label={t('baseMap.elevationFiles')}
				options={hgtOptions}
				setOptions={handleSetHgtDirPath}
				optKey={'hgtDirPath'}
				dirs={appDirs?.dem ?? EMPTY_STRING_ARRAY}
				onlyThreeSeconds={true}
				canDeselect={true}
				warnIfNone={true}
				modalVisible={isModalVisible}
				setModalVisible={setIsModalVisible}
			/>
			<DemDownloadButton />
		</View>
	);
};

export default HgtControl;
