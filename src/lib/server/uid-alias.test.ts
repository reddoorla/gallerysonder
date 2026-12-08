import { describe, expect, it } from 'vitest';
import { isRedirect } from '@sveltejs/kit';
import { redirectRenamedUid } from './uid-alias';

function captureRedirect(
	pathname: string,
	requestedUid: string,
	currentUid: string | null
): unknown {
	try {
		redirectRenamedUid(new URL('https://gallerysonder.com' + pathname), requestedUid, currentUid);
		return null;
	} catch (thrown: unknown) {
		return thrown;
	}
}

describe('redirectRenamedUid', () => {
	it('does nothing when the requested UID is the current one', () => {
		expect(
			captureRedirect('/rsvp/held-in-the-making', 'held-in-the-making', 'held-in-the-making')
		).toBeNull();
	});

	it('sends a renamed UID to the current one with a 301', () => {
		const thrown: unknown = captureRedirect(
			'/rsvp/interstitial',
			'interstitial',
			'held-in-the-making'
		);
		expect(isRedirect(thrown)).toBe(true);
		if (isRedirect(thrown)) {
			expect(thrown.status).toBe(301);
			expect(thrown.location).toBe('/rsvp/held-in-the-making');
		}
	});

	it('keeps the preview prefix', () => {
		const thrown: unknown = captureRedirect(
			'/preview/exhibitions/old-name',
			'old-name',
			'new-name'
		);
		expect(isRedirect(thrown)).toBe(true);
		if (isRedirect(thrown)) {
			expect(thrown.location).toBe('/preview/exhibitions/new-name');
		}
	});
});
