/**
 * External dependencies
 */
import { useCallback } from 'react';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

/**
 * Internal dependencies
 */
import ListItemModalControl from '../../../../components/generic/wrapper/ListItemModalControl';
import NumericRowControl from '../../../../components/generic/controls/NumericRowControl';
import ToggleRowControl from '../../../../components/generic/controls/ToggleRowControl';
import IconCustom from '../../../../components/generic/primitives/IconCustom';
import useMapsforgeGeneralDraft from '../../hooks/useMapsforgeGeneralDraft';
import { DRAWER_ICON_SIZE } from '../../../../constants';

const validate = (val: number) => val >= 0 && val <= 20;

/** Size of lines, text and symbols in all mapsforge layers. */
const MapScalesControl = () => {
	const { t } = useTranslation();

	const { draft, updateDraft, saveDraft } = useMapsforgeGeneralDraft();

	const handleLineScale = useCallback(
		(lineScale: number) => updateDraft({ lineScale }),
		[updateDraft]
	);
	const handleTextScale = useCallback(
		(textScale: number) => updateDraft({ textScale }),
		[updateDraft]
	);
	const handleSymbolScale = useCallback(
		(symbolScale: number) => updateDraft({ symbolScale }),
		[updateDraft]
	);
	const handleCorrectTextPacking = useCallback(
		() => updateDraft({ correctTextPacking: !draft.correctTextPacking }),
		[updateDraft, draft.correctTextPacking]
	);

	return (
		<ListItemModalControl
			anchorLabel={t('baseMap.scales')}
			anchorIcon={(props) => (
				<IconCustom
					size={DRAWER_ICON_SIZE}
					name="mapsforge_puzzle_cog"
					{...props}
				/>
			)}
			header={t('baseMap.scales')}
			afterDismiss={saveDraft}
		>
			<View style={styles.gap}>
				<Text style={styles.applyHint}>{t('baseMap.hint.applyToAllMapsforge')}</Text>

				<NumericRowControl
					label={t('baseMap.lineScale')}
					numType={'float'}
					value={draft.lineScale}
					onUpdate={handleLineScale}
					validate={validate}
					Info={t('baseMap.hint.lineScale')}
				/>

				<NumericRowControl
					label={t('baseMap.textScale')}
					numType={'float'}
					value={draft.textScale}
					onUpdate={handleTextScale}
					validate={validate}
					Info={t('baseMap.hint.textScale')}
				/>

				<NumericRowControl
					label={t('baseMap.symbolScale')}
					numType={'float'}
					value={draft.symbolScale}
					onUpdate={handleSymbolScale}
					validate={validate}
					Info={t('baseMap.hint.symbolScale')}
				/>

				<ToggleRowControl
					label={t('baseMap.correctTextPacking')}
					value={draft.correctTextPacking}
					onToggle={handleCorrectTextPacking}
					Info={t('baseMap.hint.correctTextPacking')}
				/>
			</View>
		</ListItemModalControl>
	);
};

const styles = StyleSheet.create({
	gap: { gap: 24 },
	applyHint: { marginBottom: 10 },
});

export default MapScalesControl;
