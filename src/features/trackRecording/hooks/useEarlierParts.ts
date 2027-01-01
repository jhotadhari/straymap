/**
 * External dependencies
 */
import { useQuery } from '@tanstack/react-query';

/**
 * Internal dependencies
 */
import { queryRecordingPart, recordingPartQueryKey } from '../db/recordingParts';
import { PartTotals } from '../types';

/** What the parts of a long track before line `lineId` add up to. */
const useEarlierParts = (lineId: number | null | undefined): PartTotals | undefined => {
	const { data } = useQuery({
		queryKey: recordingPartQueryKey(lineId ?? -1),
		queryFn: () => queryRecordingPart(lineId!),
		enabled: lineId != null,
		staleTime: Infinity,
	});
	return data?.before;
};

export default useEarlierParts;
