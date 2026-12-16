// Guards the cookie-consent bar.
//
// Until 2026-12-16 consent was a full-screen modal that locked scroll and
// trapped focus until the visitor chose. It is now a non-blocking bar fixed to
// the bottom of the viewport: the page scrolls and stays usable underneath, and
// focus stays wherever the visitor left it. What must not change is the
// consent itself: nothing tracks before Accept, and nothing tracks after
// "Necessary only" (stored as `cookieConsent` = 'false', the same value the old
// Reject button wrote, so a returning visitor's choice still holds).
//
// Unlike the other smoke specs these tests must NOT pre-answer consent, since
// the bar is the thing under test. Locally `.env` usually sets
// VITE_DISABLE_COOKIE_CONSENT=true, in which case the component never renders
// and these skip; CI has no `.env`, so the bar is live and they run. The skip
// is decided by that setting, read here, never by the bar failing to show up:
// a bar that is late or gone with consent enabled must fail the test.

import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** True when the bar is switched off in the environment the app was built or
 *  served under: the process env, or the `.env` files Vite itself reads. */
const consentDisabled = (() => {
	// Vite gives the process env priority over the files, so a defined value wins.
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
			// no such file: the bar is not disabled by it
		}
	}
	return false;
})();

const bar = (page: Page) => page.getByRole('region', { name: /cookie consent/i });
const TRACKER = /googletagmanager\.com|connect\.facebook\.net|facebook\.com\/tr/;

/** Records every tracker request and answers it locally, so the tests never
 *  reach Google or Meta and a request that fires is still counted. */
async function watchTrackers(page: Page) {
	const hits: string[] = [];
	await page.route(TRACKER, (route) => {
		hits.push(route.request().url());
		return route.fulfill({ status: 204, body: '' });
	});
	return hits;
}

async function openWithBar(page: Page) {
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	// The bar arrives ~3s after mount. Consent is enabled here, so a missing bar
	// is a failure, not a skip.
	await expect(bar(page)).toBeVisible({ timeout: 8000 });
}

test.describe('cookie consent bar', () => {
	test.skip(
		consentDisabled,
		'cookie consent disabled in this environment (VITE_DISABLE_COOKIE_CONSENT)'
	);

	for (const viewport of [
		{ width: 1280, height: 900 },
		{ width: 390, height: 844 }
	]) {
		test(
			`does not block the page at ${viewport.width} wide`,
			{ tag: '@smoke' },
			async ({ page }) => {
				await page.setViewportSize(viewport);
				await openWithBar(page);

				// Not a modal: no dialog role, nothing marked aria-modal.
				await expect(page.getByRole('dialog', { name: /cookie consent/i })).toHaveCount(0);
				await expect(page.locator('[aria-modal="true"]')).toHaveCount(0);

				// The page still scrolls while the bar is up.
				await page.mouse.wheel(0, 1200);
				await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
				await expect(bar(page)).toBeVisible();

				// Both choices are real buttons.
				await expect(bar(page).getByRole('button', { name: 'Accept' })).toBeVisible();
				await expect(bar(page).getByRole('button', { name: 'Necessary only' })).toBeVisible();
			}
		);
	}

	test(
		'"Necessary only" stores the choice and loads no tracker',
		{ tag: '@smoke' },
		async ({ page }) => {
			const hits = await watchTrackers(page);
			await openWithBar(page);
			expect(hits, 'a tracker loaded before any choice').toEqual([]);

			await bar(page).getByRole('button', { name: 'Necessary only' }).click();
			await expect(bar(page)).toHaveCount(0);
			expect(await page.evaluate(() => localStorage.getItem('cookieConsent'))).toBe('false');

			// A returning visitor: the stored choice holds, no bar, still no tracker.
			await page.reload();
			await page.waitForLoadState('networkidle');
			await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
			await expect(bar(page)).toHaveCount(0);
			expect(hits, 'a tracker loaded after Necessary only').toEqual([]);
		}
	);

	test('Accept stores the choice and loads the trackers', { tag: '@smoke' }, async ({ page }) => {
		const hits = await watchTrackers(page);
		await openWithBar(page);
		expect(hits, 'a tracker loaded before Accept').toEqual([]);

		await bar(page).getByRole('button', { name: 'Accept' }).click();
		await expect(bar(page)).toHaveCount(0);
		expect(await page.evaluate(() => localStorage.getItem('cookieConsent'))).toBe('true');
		await expect.poll(() => hits.some((u) => u.includes('googletagmanager.com'))).toBe(true);
		await expect.poll(() => hits.some((u) => u.includes('connect.facebook.net'))).toBe(true);
	});

	test(
		'is reachable by keyboard and leaves focus where the visitor put it',
		{ tag: '@smoke' },
		async ({ page }) => {
			await page.goto('/');
			await page.waitForLoadState('networkidle');
			// Put focus somewhere on the page before the bar arrives.
			await page.keyboard.press('Tab');
			const before = await page.evaluate(() => document.activeElement?.outerHTML);
			await expect(bar(page)).toBeVisible({ timeout: 8000 });
			expect(await page.evaluate(() => document.activeElement?.outerHTML)).toBe(before);

			// Tab moves between the two buttons, and Enter chooses.
			const accept = bar(page).getByRole('button', { name: 'Accept' });
			const necessary = bar(page).getByRole('button', { name: 'Necessary only' });
			await accept.focus();
			await page.keyboard.press('Tab');
			await expect(necessary).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(bar(page)).toHaveCount(0);
		}
	);

	test(
		'stays under the newsletter overlay and leaves it its focus',
		{ tag: '@smoke' },
		async ({ page }) => {
			await page.goto('/');
			await page.waitForLoadState('networkidle');

			// Open the newsletter first, so its focus trap is armed when the bar arrives.
			await page.locator('footer').scrollIntoViewIfNeeded();
			await page.locator('footer').getByText('Subscribe to our newsletter').click();
			await expect(page.locator('#newsletter-email')).toBeVisible();
			const inNewsletter = () =>
				page.evaluate(() => !!document.activeElement?.closest('[aria-label="Newsletter signup"]'));
			await expect.poll(inNewsletter).toBe(true);
			await expect(bar(page)).toBeAttached({ timeout: 8000 });

			// Focus is not pulled out of the newsletter, and what is on top at the
			// bar's button is the newsletter, not the bar.
			expect(await inNewsletter()).toBe(true);
			const barOnTop = await bar(page)
				.getByRole('button', { name: 'Accept' })
				.evaluate((btn) => {
					const r = btn.getBoundingClientRect();
					const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
					return !!hit && btn.contains(hit);
				});
			expect(barOnTop, 'the consent bar is drawn over the open newsletter').toBe(false);
		}
	);

	test('has no axe violations', { tag: '@smoke' }, async ({ page }) => {
		await openWithBar(page);
		const results = await new AxeBuilder({ page })
			.include('[aria-label="Cookie consent"]')
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations.map((v) => `${v.impact}/${v.id}: ${v.help}`)).toEqual([]);
	});
});
