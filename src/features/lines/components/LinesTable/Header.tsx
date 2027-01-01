/**
 * External dependencies
 */
import { FC, useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/**
 * Internal dependencies
 */
import { tableStyles } from '../tableResources';
import { useAppDispatch, useAppSelector } from '../../../../store/hooks';
import { selectLinesFilters, selectLinesFilterLogic } from '../../selectors';
import { setLinesFilterLogic, resetLinesFilters } from '../../slice';
import { getFilterKey } from '../../types';
import { detectFilterConflicts } from '../../db/filterConflicts';
import ButtonHighlight from '../../../../components/generic/primitives/ButtonHighlight';
import IconButtonHighlight from '../../../../components/generic/primitives/IconButtonHighlight';
import SelectColumns from './SelectColumns';
import LinesFilterModals from './FilterModals';
import FilterBadge from '../FilterModals/FilterBadge';
import FilterConflictModal from '../FilterModals/FilterConflictModal';
import { ColumnFilter } from '../../types';
import { sprintf } from 'sprintf-js';
import { sharedStyles } from '../../../../sharedStyles';
import { useButtonProps } from '../../../../compose/useButtonProps';

const Header: FC = () => {
	const theme = useTheme();
	const { t } = useTranslation();
	const dispatch = useAppDispatch();

	const filters = useAppSelector(selectLinesFilters);
	const filterLogic = useAppSelector(selectLinesFilterLogic);

	const [filterModalVisible, setFilterModalVisible] = useState(false);
	const [editFilter, setEditFilter] = useState<ColumnFilter | undefined>(undefined);
	const [conflictModalVisible, setConflictModalVisible] = useState(false);

	const hasFilters = filters.length > 0;
	const hasMultipleFilters = filters.length >= 2;

	const conflicts = useMemo(
		() => detectFilterConflicts(filters, filterLogic),
		[filters, filterLogic]
	);
	const hasConflicts = conflicts.length > 0 && filterLogic === 'and';

	const handleToggleFilterLogic = useCallback(() => {
		dispatch(setLinesFilterLogic(filterLogic === 'and' ? 'or' : 'and'));
	}, [dispatch, filterLogic]);

	const handleResetFilters = useCallback(() => {
		dispatch(resetLinesFilters());
	}, [dispatch]);

	const handleOpenNewFilter = useCallback(() => {
		setEditFilter(undefined);
		setFilterModalVisible(true);
	}, []);

	const handleOpenEditFilter = useCallback((filter: ColumnFilter) => {
		setEditFilter(filter);
		setFilterModalVisible(true);
	}, []);

	const handleDismissFilterModal = useCallback(() => {
		setFilterModalVisible(false);
		setEditFilter(undefined);
	}, []);

	const handleOpenConflictModal = useCallback(() => {
		setConflictModalVisible(true);
	}, []);

	const handleDismissConflictModal = useCallback(() => {
		setConflictModalVisible(false);
	}, []);

	const style = useMemo(
		() => [
			tableStyles.header,
			{
				borderColor: theme.colors.onBackground,
				flexDirection: 'column' as const,
			},
		],
		[theme]
	);

	const rowStyleFullWidth = useMemo(
		(): ViewStyle[] => [
			tableStyles.flexRowGap,
			{ alignItems: 'center', width: '100%' },
		],
		[]
	);

	const rowStyle = useMemo(() => [tableStyles.flexRowGap, { alignItems: 'center' as const }], []);

	const scrollStyle = useMemo(() => ({ flexShrink: 1, alignSelf: 'center' as const }), []);

	const scrollContentStyle = useMemo(() => ({ alignItems: 'center' as const }), []);

	const disabledIconStyle = useMemo(() => sharedStyles.disabled, []);

	const buttonPropsLogic = useButtonProps({
		alignWithIconButton: true,
	});

	return (
		<View style={style}>
			{/* Row 1: reset filters, AND/OR toggle, conflict warning, column selector */}
			<View style={rowStyleFullWidth}>
				<IconButtonHighlight
					icon="filter-plus-outline"
					size={20}
					onPress={handleOpenNewFilter}
					accessibilityLabel={t('lines.addFilter')}
					mode="outlined"
				/>

				{hasMultipleFilters && (
					<ButtonHighlight
						{...buttonPropsLogic}
						onPress={handleToggleFilterLogic}
					>
						{sprintf(
							t('lines.filterLogic'),
							filterLogic === 'and'
								? t('lines.filterLogicAnd')
								: t('lines.filterLogicOr')
						)}
					</ButtonHighlight>
				)}

				{hasConflicts && (
					<IconButtonHighlight
						icon="alert-outline"
						size={20}
						onPress={handleOpenConflictModal}
						accessibilityLabel={t('lines.filterConflictTitle')}
						mode="outlined"
						iconColor={theme.colors.error}
					/>
				)}

				<View style={styles.spacer} />

				<SelectColumns />
			</View>

			{/* Row 2: filter badges + remove filter button */}
			<View style={rowStyle}>
				<ScrollView
					horizontal={true}
					showsHorizontalScrollIndicator={false}
					style={scrollStyle}
					contentContainerStyle={scrollContentStyle}
				>
					{hasFilters && (
						<View style={tableStyles.flexRowGap}>
							{filters.map((filter) => (
								<FilterBadge
									key={getFilterKey(filter)}
									filter={filter}
									onPress={() => handleOpenEditFilter(filter)}
								/>
							))}
						</View>
					)}
				</ScrollView>
				<IconButtonHighlight
					icon="filter-remove-outline"
					size={20}
					onPress={handleResetFilters}
					accessibilityLabel={t('lines.a11y.removeAllFilters')}
					mode="outlined"
					disabled={!hasFilters}
					style={!hasFilters && disabledIconStyle}
				/>
			</View>

			<LinesFilterModals
				visible={filterModalVisible}
				editFilter={editFilter}
				onDismiss={handleDismissFilterModal}
			/>

			<FilterConflictModal
				visible={conflictModalVisible}
				conflicts={conflicts}
				onDismiss={handleDismissConflictModal}
			/>
		</View>
	);
};

const styles = StyleSheet.create({
	spacer: { flex: 1 },
});

export default Header;
