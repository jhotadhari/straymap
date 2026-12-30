/** Whether north is up, as far as one can see. */
export const isNorthUp = (bearing: number) => {
	'worklet';
	const turned = Math.abs(bearing % 360);
	return Math.min(turned, 360 - turned) < 1;
};
