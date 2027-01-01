/**
 * External dependencies
 */
import {
	Fragment,
	memo,
	ReactElement,
	ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from 'react';
import { Linking, StyleSheet, View, TextInputProps } from 'react-native';
import { Text, useTheme, TextInput } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { get } from 'lodash-es';
import LucideIcons from '@react-native-vector-icons/lucide/static';

/**
 * Internal dependencies
 */
import { selectNeverGoOnline } from '../../../../onlineAccess/selectors';
import { OptionBase } from '../../../../../types';
import NumericRowControl from '../../../../../components/generic/controls/NumericRowControl';
import InfoLabelRow from '../../../../../components/generic/infoWrapper/InfoLabelRow';
import CacheControl from './CacheControl';
import { defaults } from '../../../defaults';
import {
	TextInputNativeMultiline,
	TextInputNativeMultilineControlled,
} from '../../../../../components/generic/primitives/TextInputNativeMultiline';
import { LayerConfig, LayerConfigOptionsOnlineRasterXYZ } from '../../../types';
import { useLayerTemp } from '../../../hooks/useLayerTemp';
import { useAppDispatch, useAppSelector } from '../../../../../store/hooks';
import { selectLayerTemp } from '../../../selectors';
import { setLayerTemp } from '../../../slice';
import NumericRowControlMulti from '../../../../../components/generic/controls/NumericRowControlMulti';
import { stringifyProp } from '../../../utils';
import ButtonHighlightMenuControl from '../../../../../components/generic/wrapper/ButtonHighlightMenuControl';
import { useTextInputTheme } from '../../../../../compose/useTextInputTheme';
import type { KnownOnlineUrls } from '../../../worldMap';

interface SourceOption extends OptionBase {
	url?: `http://${string}` | `https://${string}`;
	Attribution?: () => ReactElement;
	/** Covers one country or region only, not the whole world. */
	national?: true;
	/** Highest zoom level the provider has tiles for. Only where known; else the default. */
	maxZoom?: number;
}

/** The credit of a source, as the provider asks for it, linking the provider. */
const AttributionLink = ({ url, children }: { url: string; children: ReactNode }) => {
	const theme = useTheme();
	const linkStyle = useMemo(() => ({ color: get(theme.colors, 'link') }), [theme]);
	return (
		<Text
			style={linkStyle}
			onPress={() => Linking.openURL(url)}
		>
			{children}
		</Text>
	);
};

export const sourceOptions: SourceOption[] = [
	{
		key: 'OpenStreetMap',
		label: 'OpenStreetMap',
		url: 'https://tile.openstreetmap.org/{Z}/{X}/{Y}.png',
		Attribution: () => {
			const theme = useTheme();
			const linkStyle = useMemo(() => ({ color: get(theme.colors, 'link') }), [theme]);
			return (
				<Text
					style={linkStyle}
					onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
				>
					&copy; OpenStreetMap contributors
				</Text>
			);
		},
	},
	{
		key: 'OpenTopoMap',
		label: 'OpenTopoMap',
		url: 'https://a.tile.opentopomap.org/{Z}/{X}/{Y}.png',
		Attribution: () => {
			const theme = useTheme();
			const linkStyle = useMemo(() => ({ color: get(theme.colors, 'link') }), [theme]);
			return (
				<View>
					<Text
						style={linkStyle}
						onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}
					>
						&copy; OpenStreetMap contributors
					</Text>
					<Text
						style={linkStyle}
						onPress={() => Linking.openURL('http://viewfinderpanoramas.org')}
					>
						SRTM
					</Text>
					<Text
						style={linkStyle}
						onPress={() => Linking.openURL('https://opentopomap.org')}
					>
						Map style: &copy; OpenTopoMap
					</Text>
					<Text
						style={linkStyle}
						onPress={() =>
							Linking.openURL('https://creativecommons.org/licenses/by-sa/3.0')
						}
					>
						CC-BY-SA
					</Text>
				</View>
			);
		},
	},
	{
		key: 'EsriWorldImagery',
		label: 'Esri World Imagery',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{Z}/{Y}/{X}',
		Attribution: () => (
			<Text>
				Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye,
				Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community
			</Text>
		),
	},
	{
		key: 'EsriWorldStreetMap',
		label: 'Esri World StreetMap',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{Z}/{Y}/{X}',
		Attribution: () => (
			<Text>
				Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN,
				Esri Japan, METI, Esri China (Hong Kong), Esri (Thailand), TomTom, 2012
			</Text>
		),
	},
	{
		key: 'EsriWorldTopoMap',
		label: 'Esri World TopoMap',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{Z}/{Y}/{X}',
		Attribution: () => (
			<Text>
				Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ, TomTom, Intermap, iPC, USGS, FAO,
				NPS, NRCAN, GeoBase, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China
				(Hong Kong), and the GIS User Community
			</Text>
		),
	},
	{
		key: 'EsriWorldGrayCanvas',
		label: 'Esri World GrayCanvas',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{Z}/{Y}/{X}',
		Attribution: () => <Text>Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ</Text>,
	},
	{
		key: 'EsriWorldTerrain',
		label: 'Esri World Terrain',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{Z}/{Y}/{X}',
		Attribution: () => (
			<Text>Tiles &copy; Esri &mdash; Source: USGS, Esri, TANA, DeLorme, and NPS</Text>
		),
	},
	{
		key: 'EsriWorldShadedRelief',
		label: 'Esri World ShadedRelief',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{Z}/{Y}/{X}',
		Attribution: () => <Text>Tiles &copy; Esri &mdash; Source: Esri</Text>,
	},
	{
		key: 'EsriWorldPhysical',
		label: 'Esri World Physical',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{Z}/{Y}/{X}',
		Attribution: () => <Text>Tiles &copy; Esri &mdash; Source: US National Park Service</Text>,
	},
	{
		key: 'EsriOceanBasemap',
		label: 'Esri Ocean Basemap',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{Z}/{Y}/{X}',
		Attribution: () => (
			<Text>
				Tiles &copy; Esri &mdash; Sources: GEBCO, NOAA, CHS, OSU, UNH, CSUMB, National
				Geographic, DeLorme, NAVTEQ, and Esri
			</Text>
		),
	},
	{
		key: 'EsriNatGeoWorldMap',
		label: 'Esri NatGeo World Map',
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{Z}/{Y}/{X}',
		Attribution: () => (
			<Text>
				Tiles &copy; Esri &mdash; National Geographic, Esri, DeLorme, NAVTEQ, UNEP-WCMC,
				USGS, NASA, ESA, METI, NRCAN, GEBCO, NOAA, iPC
			</Text>
		),
	},
	{
		key: 'EOXSentinel2Cloudless2016',
		label: 'EOX Sentinel-2 cloudless 2016',
		url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{Z}/{Y}/{X}.jpg',
		Attribution: () => (
			<AttributionLink url="https://cloudless.eox.at">
				EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified
				Copernicus Sentinel data 2016 & 2017). Licence: CC BY 4.0
			</AttributionLink>
		),
		// Zoom levels 0 to 14 in EPSG:3857, per the provider's documentation.
		maxZoom: 14,
	},
	{
		key: 'USGSImagery',
		label: 'USGS Imagery (US)',
		url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{Z}/{Y}/{X}',
		national: true,
		// Tiles up to level 16 (17 is not found).
		maxZoom: 16,
		Attribution: () => (
			<AttributionLink url="https://www.usgs.gov/faqs/what-are-terms-uselicensing-map-services-and-data-national-map">
				Map services and data available from U.S. Geological Survey, National Geospatial
				Program
			</AttributionLink>
		),
	},
	{
		key: 'IGNOrthophotos',
		label: 'IGN Orthophotos (France)',
		url: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={Z}&TILEROW={Y}&TILECOL={X}&FORMAT=image/jpeg',
		national: true,
		// The matrix set PM_0_19 of the capabilities.
		maxZoom: 19,
		Attribution: () => (
			<AttributionLink url="https://geoservices.ign.fr/cgu-licences">
				Source: IGN, Open Licence 2.0 (Etalab)
			</AttributionLink>
		),
	},
	{
		key: 'PNOAOrthophotos',
		label: 'PNOA Orthophotos (Spain)',
		url: 'https://www.ign.es/wmts/pnoa-ma?service=WMTS&request=GetTile&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&tilematrix={Z}&tilerow={Y}&tilecol={X}&format=image/jpeg',
		national: true,
		// Tiles are generated up to level 19, per the provider's product page.
		maxZoom: 19,
		Attribution: () => (
			<AttributionLink url="https://pnoa.ign.es">
				PNOA cedido por © Instituto Geográfico Nacional de España (CC BY 4.0)
			</AttributionLink>
		),
	},
	{
		key: 'BasemapATOrthophoto',
		label: 'basemap.at Orthofoto (Austria)',
		url: 'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{Z}/{Y}/{X}.jpeg',
		national: true,
		Attribution: () => (
			<AttributionLink url="https://www.basemap.at">
				Datenquelle: basemap.at (CC BY 4.0)
			</AttributionLink>
		),
	},
	{
		key: 'SWISSIMAGE',
		label: 'SWISSIMAGE (Switzerland)',
		url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{Z}/{X}/{Y}.jpeg',
		national: true,
		Attribution: () => (
			<AttributionLink url="https://www.swisstopo.admin.ch">© swisstopo</AttributionLink>
		),
	},
	{
		key: 'PDOKLuchtfoto',
		label: 'PDOK Luchtfoto (Netherlands)',
		url: 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{Z}/{X}/{Y}.jpeg',
		national: true,
		Attribution: () => (
			<AttributionLink url="https://www.beeldmateriaal.nl">
				Kadaster / Beeldmateriaal.nl, CC BY 4.0
			</AttributionLink>
		),
	},
	{
		key: 'custom',
		label: 'custom',
	},
];

/** The online maps of the app, by how much of the world they cover. */
export const sourceUrlsByCoverage: KnownOnlineUrls = {
	world: sourceOptions.flatMap(({ url, national }) => (url && !national ? [url] : [])),
	national: sourceOptions.flatMap(({ url, national }) => (url && national ? [url] : [])),
};

/**
 * The zoomMax a layer gets when the user picks this source: its own maximum,
 * else the default. Undefined for a preset without URL (custom): the user's value stays.
 */
export const getSourceZoomMax = (key: string): number | undefined => {
	const source = sourceOptions.find((opt) => opt.key === key);
	if (!source?.url) {
		return undefined;
	}
	return source.maxZoom ?? defaults.layerConfigOptions['online-raster-xyz'].zoomMax;
};

const SourceRowControl = memo<{}>(() => {
	const { t } = useTranslation();
	const theme = useTheme();

	const layerTemp = useAppSelector(selectLayerTemp) as
		| undefined
		| LayerConfig<LayerConfigOptionsOnlineRasterXYZ>;

	const dispatch = useAppDispatch();

	const [selectedOpt, setSelectedOpt] = useState(
		layerTemp?.options?.url
			? get(
					sourceOptions.find((opt) => opt.url === layerTemp.options?.url),
					'key',
					'custom'
				)
			: sourceOptions[0].key
	);

	const [customUrl, setCustomUrl] = useState<undefined | string>(
		'custom' === selectedOpt ? get(layerTemp?.options, 'url', undefined) : undefined
	);

	const urlIsValid = useMemo(
		() =>
			selectedOpt !== 'custom' ||
			('string' === typeof customUrl &&
				/^https?:\/\//.test(customUrl) &&
				/{X}/.test(customUrl) &&
				/{Y}/.test(customUrl) &&
				/{Z}/.test(customUrl)),
		[selectedOpt, customUrl]
	);

	const warningIcon = useMemo(() => {
		if (selectedOpt !== 'custom' || urlIsValid) return undefined;
		return ({ size }: { size: number }) => (
			<LucideIcons
				size={size}
				color={theme.colors.error}
				name="triangle-alert"
			/>
		);
	}, [
		selectedOpt,
		urlIsValid,
		theme,
	]);

	useEffect(() => {
		if (urlIsValid) {
			dispatch(
				setLayerTemp(
					(layerTemp) =>
						layerTemp &&
						({
							...layerTemp,
							options: {
								...layerTemp.options,
								url:
									selectedOpt === 'custom'
										? customUrl
										: get(
												sourceOptions.find(
													(opt) => opt.key === selectedOpt
												),
												'url',
												''
											),
							},
						} as LayerConfig)
				)
			);
		}
	}, [
		urlIsValid,
		selectedOpt,
		customUrl,
		dispatch,
	]);

	const Attribution: undefined | SourceOption['Attribution'] = useMemo(
		() =>
			'custom' === selectedOpt
				? undefined
				: get(
						sourceOptions.find((opt) => opt.url === layerTemp?.options?.url),
						'Attribution'
					),
		[selectedOpt, layerTemp?.options?.url]
	);

	const renderUrlInput = useCallback(
		(props: TextInputProps) =>
			'custom' === selectedOpt ? (
				<TextInputNativeMultiline {...props} />
			) : (
				<TextInputNativeMultilineControlled {...props} />
			),
		[selectedOpt]
	);

	const urlInputTheme = useTextInputTheme();

	// Only a pick changes the zoom max. Opening the dialog must keep the saved one.
	const handleSourcePick = useCallback(
		(key: string) => {
			if (key === selectedOpt) {
				return;
			}
			setSelectedOpt(key);
			const zoomMax = getSourceZoomMax(key);
			if (zoomMax === undefined) {
				return;
			}
			dispatch(
				setLayerTemp(
					(layerTemp) =>
						layerTemp &&
						({
							...layerTemp,
							options: {
								...layerTemp.options,
								zoomMax,
							},
						} as LayerConfig)
				)
			);
		},
		[selectedOpt, dispatch]
	);

	return (
		<InfoLabelRow
			label={t('baseMap.source')}
			Info={t('baseMap.hint.xyzSource')}
			Below={
				<View style={styles.belowWrapper}>
					<TextInput
						disabled={'custom' !== selectedOpt}
						placeholder="https://...{Z}/{X}/{Y}.png"
						multiline={true}
						render={renderUrlInput}
						dense={true}
						error={!urlIsValid}
						theme={urlInputTheme}
						style={styles.textInput}
						value={
							'custom' === selectedOpt
								? customUrl || ''
								: get(
										sourceOptions.find((opt) => opt.key === selectedOpt),
										'url',
										''
									)
						}
						onChangeText={setCustomUrl}
					/>

					{Attribution && (
						<View style={styles.attributionWrapper}>
							<Attribution />
						</View>
					)}
				</View>
			}
		>
			<ButtonHighlightMenuControl
				options={sourceOptions}
				value={selectedOpt}
				setValue={handleSourcePick}
				anchorIcon={warningIcon}
				anchorLabel={t(
					get(
						sourceOptions.find((opt) => opt.key === selectedOpt),
						'label',
						''
					)
				)}
			/>
		</InfoLabelRow>
	);
});

const validateZoom = (val: number) => val >= 0;
const validateAlpha = (val: number) => val >= 0 && val <= 1;
const zoomOptLabels = ['min', 'max'];

const LayerControlOnlineRasterXYZ = memo<{}>(() => {
	const { layerTemp, setOptions } = useLayerTemp<LayerConfigOptionsOnlineRasterXYZ>();

	const { t } = useTranslation();

	const neverGoOnline = useAppSelector(selectNeverGoOnline);

	const cacheDirChild = useMemo(
		() => stringifyProp(layerTemp?.options?.url || ''),
		[layerTemp?.options]
	);

	const enabledZoomValues = useMemo(
		() => [layerTemp?.options?.enabledZoomMin ?? 0, layerTemp?.options?.enabledZoomMax ?? 0],
		[layerTemp?.options?.enabledZoomMin, layerTemp?.options?.enabledZoomMax]
	);

	const zoomValues = useMemo(
		() => [layerTemp?.options?.zoomMin ?? 0, layerTemp?.options?.zoomMax ?? 0],
		[layerTemp?.options?.zoomMin, layerTemp?.options?.zoomMax]
	);

	const handleEnabledZoomUpdate = useCallback(
		(newValues: number[]) =>
			setOptions({
				...(layerTemp?.options ?? {}),
				['enabledZoomMin']: newValues[0],
				['enabledZoomMax']: newValues[1],
			}),
		[layerTemp?.options, setOptions]
	);

	const handleZoomUpdate = useCallback(
		(newValues: number[]) =>
			setOptions({
				...(layerTemp?.options ?? {}),
				['zoomMin']: newValues[0],
				['zoomMax']: newValues[1],
			}),
		[layerTemp?.options, setOptions]
	);

	const handleAlphaUpdate = useCallback(
		(newValue: number) =>
			setOptions({
				...(layerTemp?.options ?? {}),
				alpha: newValue,
			}),
		[layerTemp?.options, setOptions]
	);

	return (
		<Fragment>
			{neverGoOnline && <Text>{t('onlineAccess.layerBlocked')}</Text>}

			<SourceRowControl />

			<NumericRowControlMulti
				label={t('enabled')}
				optLabels={zoomOptLabels}
				saveOnType={false}
				values={enabledZoomValues}
				onUpdate={handleEnabledZoomUpdate}
				validate={validateZoom}
				Info={t('baseMap.hint.enabled') + '\n\n' + t('baseMap.hint.zoomGeneralInfo')}
			/>

			<NumericRowControlMulti
				label={t('baseMap.zoom')}
				optLabels={zoomOptLabels}
				saveOnType={false}
				values={zoomValues}
				onUpdate={handleZoomUpdate}
				validate={validateZoom}
				Info={t('baseMap.hint.zoom') + '\n\n' + t('baseMap.hint.zoomGeneralInfo')}
			/>

			<NumericRowControl
				label={t('opacity')}
				numType={'float'}
				value={layerTemp?.options?.alpha ?? 0}
				onUpdate={handleAlphaUpdate}
				validate={validateAlpha}
				Info={t('baseMap.hint.opacity')}
			/>

			<CacheControl
				options={layerTemp?.options ?? {}}
				setOptions={setOptions}
				baseDefault={
					defaults.layerConfigOptions['online-raster-xyz'].cacheDirBase as string
				}
				cacheDirChild={cacheDirChild}
			/>
		</Fragment>
	);
});

const styles = StyleSheet.create({
	belowWrapper: {
		marginVertical: 8,
	},
	textInput: { width: '100%' },
	attributionWrapper: { marginTop: 10 },
});

// Derive a fallback label: known source name if matched, otherwise the raw URL.
export const getPlaceholderLabel = (layer: LayerConfig) => {
	const options = layer.options as LayerConfigOptionsOnlineRasterXYZ;
	const url = options?.url;
	if (!url) return undefined;
	const source = sourceOptions.find((opt) => opt.url === url);
	return source && source.key !== 'custom' ? source.label : url;
};

export default LayerControlOnlineRasterXYZ;
