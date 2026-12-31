/**
 * Asks after a download of a map or a theme whether to use it.
 */

/**
 * External dependencies
 */
import { FC, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { sprintf } from 'sprintf-js';

/**
 * Internal dependencies
 */
import ButtonHighlight from '../../../../components/generic/primitives/ButtonHighlight';
import ModalWrapper from '../../../../components/generic/wrapper/ModalWrapper';
import { useButtonProps } from '../../../../compose/useButtonProps';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import { selectCompleted, selectInstalled } from '../../../downloads/selectors';
import { dismissCompleted } from '../../../downloads/slice';
import { addMapLayer, addThemeProfile, hasMapLayer } from '../../downloads/apply';
import { selectLayers, selectMapsforgeProfiles } from '../../selectors';
import { setLayers, setMapsforgeProfiles } from '../../slice';
import { getLayerKind, getNewLayer, getNewProfile } from '../../utils';
import type { LayerConfig } from '../../types';

const CompletedDownloadPrompt: FC = () => {
	const { t } = useTranslation();
	const dispatch = useAppDispatch();
	const buttonProps = useButtonProps({});

	const completed = useAppSelector(selectCompleted);
	const installed = useAppSelector(selectInstalled);
	// With what is being edited, so that it is not lost.
	const layers = useAppSelector((state) => selectLayers(state, { temp: true }));
	const profiles = useAppSelector((state) => selectMapsforgeProfiles(state, { temp: true }));

	const id = completed.find((other) =>
		[
			'map',
			'worldMap',
			'theme',
		].includes(installed[other]?.job.category ?? '')
	);
	const record = id ? installed[id] : undefined;
	const category = record?.job.category;
	const path =
		category === 'theme'
			? record?.paths.find((p) => p.endsWith('/Elevate.xml'))
			: record?.paths.find((p) => p.endsWith('.map') || p.endsWith('.mbtiles'));

	// Nothing to ask for an update of a file that is used already.
	const isUsed =
		!path ||
		(category === 'theme'
			? profiles.some(({ theme }) => theme === path)
			: hasMapLayer(layers, path));

	useEffect(() => {
		if (id && isUsed) {
			dispatch(dismissCompleted(id));
		}
	}, [
		id,
		isUsed,
		dispatch,
	]);

	if (!id || !record || isUsed) {
		return null;
	}

	const dismiss = () => dispatch(dismissCompleted(id));

	const accept = () => {
		if (category === 'theme') {
			const profile = { ...getNewProfile(), name: record.job.title, theme: path! };
			dispatch(
				setMapsforgeProfiles({
					temp: false,
					mapsforgeProfiles: addThemeProfile(profiles, profile),
				})
			);
		} else {
			const layer: LayerConfig = {
				...getNewLayer(),
				type: category === 'worldMap' ? 'raster-MBtiles' : 'mapsforge',
				options: {
					mapFile: path as `/${string}`,
					...(category === 'map' && { profile: 'default' }),
				},
			};
			dispatch(
				setLayers({
					temp: false,
					layers: addMapLayer(
						layers,
						layer,
						category as 'map' | 'worldMap',
						(other) => getLayerKind(other) === 'base'
					),
				})
			);
		}
		dismiss();
	};

	return (
		<ModalWrapper
			visible={true}
			onDismiss={dismiss}
			headerLabel={record.job.title}
		>
			<View style={styles.content}>
				<Text>{sprintf(t('baseMap.downloads.done'), record.job.title)}</Text>
				<Text>
					{t(`baseMap.downloads.${category === 'theme' ? 'askProfile' : 'askLayer'}`)}
				</Text>
				<View style={styles.buttons}>
					<ButtonHighlight
						{...buttonProps}
						onPress={accept}
					>
						{t('baseMap.downloads.yes')}
					</ButtonHighlight>
					<ButtonHighlight
						{...buttonProps}
						onPress={dismiss}
					>
						{t('baseMap.downloads.no')}
					</ButtonHighlight>
				</View>
			</View>
		</ModalWrapper>
	);
};

const styles = StyleSheet.create({
	content: { gap: 16, marginVertical: 16 },
	buttons: { flexDirection: 'row', gap: 8 },
});

export default CompletedDownloadPrompt;
