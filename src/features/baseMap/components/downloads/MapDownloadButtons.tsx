/**
 * External dependencies
 */
import { FC, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import ButtonHighlight from '../../../../components/generic/primitives/ButtonHighlight';
import ModalWrapper from '../../../../components/generic/wrapper/ModalWrapper';
import { useButtonProps } from '../../../../compose/useButtonProps';
import type { ListKey } from '../../downloads/files';
import MapDownloadList from './MapDownloadList';

const ALL_LISTS: ListKey[] = [
	'maps',
	'world',
	'theme',
];

/** A button per list, which opens it. */
const MapDownloadButtons: FC<{ lists?: ListKey[]; withTheme?: boolean }> = ({
	lists = ALL_LISTS,
	withTheme,
}) => {
	const { t } = useTranslation();
	const buttonProps = useButtonProps({});
	const [openList, setOpenList] = useState<ListKey>();

	return (
		<View style={styles.buttons}>
			{lists.map((list) => (
				<ButtonHighlight
					key={list}
					{...buttonProps}
					icon="download"
					onPress={() => setOpenList(list)}
				>
					{t(`baseMap.downloads.button.${list}`)}
				</ButtonHighlight>
			))}

			{openList && (
				<ModalWrapper
					visible={true}
					onDismiss={() => setOpenList(undefined)}
					headerLabel={t(`baseMap.downloads.button.${openList}`)}
				>
					<MapDownloadList
						list={openList}
						withTheme={withTheme && openList === 'maps'}
					/>
				</ModalWrapper>
			)}
		</View>
	);
};

const styles = StyleSheet.create({
	buttons: { gap: 8, marginVertical: 4, alignItems: 'flex-start' },
});

export default MapDownloadButtons;
