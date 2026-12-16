// Guards the aggregate consent tally's beacons: the consent UI counts
// "shown" when it appears, then "accept" or "necessary" on the choice, each a
// bare event name posted to the site's own /api/notice. Written against the
// buttons, not the container, so it holds for the full-screen gate and for the
// bottom bar that replaces it (#185).
//
// Like cookie-consent.spec.ts this must not pre-answer consent, and it skips
// only when the environment turns consent off.

import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

const consentDisabled = (() => {
	const fromEnv = process.env.VITE_DISABLE_COOKIE_CONSENT;
	if (fromEnv !== undefined) return fromEnv === 'true';
	for (const file of ['.env', '.env.local']) {
		try {
			if (
				/^\s*VITE_DISABLE_COOKIE_CONSENT\s*=\s*['"]?true['"]?\s*(#.*)?$/m.test(
					readFileSync(file, 'utf8')
				)
			)
				return true;
		} catch {
			// no such file
		}
	}
	return false;
})();

/** Records each beacon's body and answers it locally. */
async function watchBeacons(page: Page) {
	const events: string[] = [];
	await page.route('**/api/notice', async (route) => {
		const req = route.request();
		expect(req.method()).toBe('POST');
		events.push(req.postData() ?? '');
		await route.fulfill({ status: 204, body: '' });
	});
	return events;
}

async function openConsent(page: Page) {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	// The consent UI arrives ~3 s after mount; enabled here, so missing is a failure.
	await expect(page.getByRole('button', { name: /^accept$/i })).toBeVisible({ timeout: 8000 });
}

test.describe('consent tally', () => {
	test.skip(
		consentDisabled,
		'cookie consent disabled in this environment (VITE_DISABLE_COOKIE_CONSENT)'
	);

	test('counts "shown", then "accept"', { tag: '@smoke' }, async ({ page }) => {
		const events = await watchBeacons(page);
		await openConsent(page);
		await expect.poll(() => events).toEqual(['shown']);
		await page.getByRole('button', { name: /^accept$/i }).click();
		await expect.poll(() => events).toEqual(['shown', 'accept']);
	});

	test('counts "shown", then "necessary"', { tag: '@smoke' }, async ({ page }) => {
		const events = await watchBeacons(page);
		await openConsent(page);
		await page.getByRole('button', { name: /^(reject|necessary only)$/i }).click();
		await expect.poll(() => events).toEqual(['shown', 'necessary']);
	});

	test('a returning visitor is not counted again', { tag: '@smoke' }, async ({ page }) => {
		await page.addInitScript(() => window.localStorage.setItem('cookieConsent', 'false'));
		const events = await watchBeacons(page);
		await page.clock.install();
		await page.goto('/');
		await page.waitForLoadState('networkidle');
		await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
		// Run well past the 3 s timer in virtual time: the UI must not come, and
		// nothing may be counted.
		await page.clock.runFor(5000);
		await expect(page.getByRole('button', { name: /^accept$/i })).toHaveCount(0);
		expect(events).toEqual([]);
	});

	test('the endpoint takes a real beacon', { tag: '@smoke' }, async ({ request }) => {
		// Unrouted: the dev server's own handler, with no ingest configured, must
		// accept the three events and refuse anything else.
		for (const e of ['shown', 'accept', 'necessary']) {
			const res = await request.post('/api/notice', {
				data: e,
				headers: { 'content-type': 'text/plain' }
			});
			expect(res.status(), e).toBe(204);
		}
		const bad = await request.post('/api/notice', {
			data: 'evil',
			headers: { 'content-type': 'text/plain' }
		});
		expect(bad.status()).toBe(400);
	});
});
