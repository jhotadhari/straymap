/**
 * Internal dependencies
 */
import { registerErrorToastHandler, showErrorToast } from '../ErrorToast/service';

describe('registerErrorToastHandler', () => {
	it('keeps a newer handler when the old one leaves later', () => {
		const oldHandler = jest.fn();
		const newHandler = jest.fn();
		const leaveOld = registerErrorToastHandler(oldHandler);
		registerErrorToastHandler(newHandler);

		leaveOld();
		showErrorToast('message');

		expect(newHandler).toHaveBeenCalledWith('message');
		expect(oldHandler).not.toHaveBeenCalled();
	});
});
