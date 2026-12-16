import { describe, it, expect, vi } from 'vitest';
import { handleConsentTally, parseConsentEvent, readCapped } from './consent-tally';

const beacon = (body: string, headers: Record<string, string> = {}) =>
	new Request('https://gallerysonder.com/api/notice', {
		method: 'POST',
		body,
		headers: {
			'content-type': 'text/plain',
			'user-agent': 'Mozilla/5.0 test-agent',
			referer: 'https://gallerysonder.com/artists/someone',
			cookie: 'cookieConsent=x',
			'x-forwarded-for': '203.0.113.9',
			...headers
		}
	});

const config = { url: 'https://ingest.example/api/forms/gallerysonder', token: 'tok' };

describe('parseConsentEvent', () => {
	it('accepts exactly the three events', () => {
		expect(parseConsentEvent('shown')).toBe('shown');
		expect(parseConsentEvent('accept')).toBe('accept');
		expect(parseConsentEvent('necessary')).toBe('necessary');
		expect(parseConsentEvent(' accept\n')).toBe('accept');
	});
	it('rejects anything else', () => {
		for (const v of ['', 'reject', 'Accept', 'shown2', '{"_consentTally":"shown"}', 'toString'])
			expect(parseConsentEvent(v), v).toBeNull();
	});
});

describe('readCapped', () => {
	it('refuses a body over the cap, declared or not', async () => {
		expect(await readCapped(beacon('x'.repeat(33)))).toBeNull();
		const undeclared = new Request('https://x/', {
			method: 'POST',
			body: new ReadableStream({
				start(c) {
					c.enqueue(new TextEncoder().encode('x'.repeat(20)));
					c.enqueue(new TextEncoder().encode('x'.repeat(20)));
					c.close();
				}
			}),
			// @ts-expect-error -- undici needs duplex for a stream body
			duplex: 'half'
		});
		expect(await readCapped(undeclared)).toBeNull();
	});
	it('reads a small body', async () => {
		expect(await readCapped(beacon('necessary'))).toBe('necessary');
	});
});

describe('handleConsentTally', () => {
	it('forwards only the event name, with the token, and answers 204', async () => {
		const fetchFn = vi.fn(async () => new Response(null, { status: 200 }));
		const res = await handleConsentTally(beacon('accept'), config, fetchFn);
		expect(res.status).toBe(204);
		expect(fetchFn).toHaveBeenCalledTimes(1);
		const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe(config.url);
		expect(JSON.parse(init.body as string)).toEqual({ _consentTally: 'accept' });
		// No identifier from the visitor's request travels on.
		const sent = JSON.stringify(init);
		for (const leak of ['203.0.113.9', 'test-agent', 'artists/someone', 'cookieConsent'])
			expect(sent, leak).not.toContain(leak);
		expect(new Headers(init.headers).get('x-forms-token')).toBe('tok');
	});

	it('rejects an unknown event and forwards nothing', async () => {
		const fetchFn = vi.fn(async () => new Response(null));
		const res = await handleConsentTally(beacon('evil'), config, fetchFn);
		expect(res.status).toBe(400);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('refuses an oversized body and forwards nothing', async () => {
		const fetchFn = vi.fn(async () => new Response(null));
		const res = await handleConsentTally(beacon('shown'.repeat(10)), config, fetchFn);
		expect(res.status).toBe(413);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('drops the event silently when the ingest is not configured', async () => {
		const fetchFn = vi.fn(async () => new Response(null));
		const res = await handleConsentTally(beacon('shown'), {}, fetchFn);
		expect(res.status).toBe(204);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('still answers 204 when the ingest is down', async () => {
		const fetchFn = vi.fn(async () => {
			throw new Error('network down');
		});
		const res = await handleConsentTally(beacon('necessary'), config, fetchFn);
		expect(res.status).toBe(204);
	});
});
