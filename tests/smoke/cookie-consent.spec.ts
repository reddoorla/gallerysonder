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

/** The request's host, compared exactly (not as a substring of the URL). */
const hostOf = (url: string) => new URL(url).hostname;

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

/** Loads `/` on Playwright's fake clock and fires the bar's 3 s timer in
 *  virtual time, so no test waits on (or races) the real clock. */
async function openWithBar(page: Page) {
	await page.clock.install();
	await page.goto('/');
	await page.waitForLoadState('networkidle');
	// Hydration first: the bar's timer is armed in onMount.
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	await page.clock.runFor(3000);
	// Consent is enabled here, so a missing bar is a failure, not a skip.
	await expect(bar(page)).toBeVisible();
	await settled(page);
}

/** Svelte's fade runs on the Web Animations API in real time, outside the fake
 *  clock; wait for it, so nothing (axe above all) reads the bar mid-fade. */
const settled = (page: Page) =>
	page.waitForFunction(() =>
		document
			.getAnimations()
			.every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)
	);

/** True when the centre of `el` is hit by `el` itself, i.e. nothing (the bar)
 *  is drawn over it. The rect only locates the point; no size is asserted. */
const unobscured = (page: Page, selector: string) =>
	page.locator(selector).evaluate((el) => {
		const r = el.getBoundingClientRect();
		const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
		return !!hit && el.contains(hit);
	});

test.describe('cookie consent bar', () => {
	test.skip(
		consentDisabled,
		'cookie consent disabled in this environment (VITE_DISABLE_COOKIE_CONSENT)'
	);

	for (const viewport of [
		{ width: 1280, height: 900 },
		{ width: 900, height: 1000 },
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

		test(
			`never covers the focused footer link at ${viewport.width} wide`,
			{ tag: '@nightly' },
			async ({ page }) => {
				await page.setViewportSize(viewport);
				await openWithBar(page);

				// A link sitting under the bar is scrolled clear of it when Tab reaches
				// it (WCAG 2.4.11), rather than taking focus where no one can see it.
				const lastFooterLink = 'footer a >> nth=-1';
				await page.locator(lastFooterLink).evaluate((el) => {
					const barTop = document
						.querySelector('[aria-label="Cookie consent"]')!
						.getBoundingClientRect().top;
					const r = el.getBoundingClientRect();
					window.scrollBy(0, r.top - barTop - 4);
				});
				expect(
					await unobscured(page, lastFooterLink),
					'setup: the link should start under the bar'
				).toBe(false);
				await page
					.locator('footer a >> nth=-2')
					.evaluate((el) => (el as HTMLElement).focus({ preventScroll: true }));
				await page.keyboard.press('Tab');
				await expect(page.locator(lastFooterLink)).toBeFocused();
				expect(await unobscured(page, lastFooterLink), 'focused footer link is under the bar').toBe(
					true
				);

				// At the very bottom of the page it is clear of the bar too.
				await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
				await expect.poll(() => unobscured(page, lastFooterLink)).toBe(true);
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

			const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight);
			const withBar = await pageHeight();
			await bar(page).getByRole('button', { name: 'Necessary only' }).click();
			await expect(bar(page)).toHaveCount(0);
			// The space held for the bar is given back once it has gone.
			await expect.poll(pageHeight).toBeLessThan(withBar);
			expect(await page.evaluate(() => localStorage.getItem('cookieConsent'))).toBe('false');

			// A returning visitor: the stored choice holds, no bar, still no tracker.
			await page.reload();
			await page.waitForLoadState('networkidle');
			await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
			await page.clock.runFor(4000);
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
		await expect.poll(() => hits.some((u) => hostOf(u) === 'www.googletagmanager.com')).toBe(true);
		await expect.poll(() => hits.some((u) => hostOf(u) === 'connect.facebook.net')).toBe(true);

		// A returning visitor who accepted: no bar, and the trackers load again.
		hits.length = 0;
		await page.reload();
		await page.waitForLoadState('networkidle');
		await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
		await expect.poll(() => hits.some((u) => hostOf(u) === 'www.googletagmanager.com')).toBe(true);
		await expect.poll(() => hits.some((u) => hostOf(u) === 'connect.facebook.net')).toBe(true);
		await page.clock.runFor(4000);
		await expect(bar(page)).toHaveCount(0);
	});

	test(
		'is reachable by keyboard and leaves focus where the visitor put it',
		{ tag: '@smoke' },
		async ({ page }) => {
			await page.clock.install();
			await page.goto('/');
			await page.waitForLoadState('networkidle');
			await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
			await page.clock.runFor(3000);
			await expect(bar(page)).toBeVisible();
			// The fade runs in real time; a grab could hang off its end.
			await settled(page);

			// With the bar up, the first Tab still lands on the skip link.
			await page.keyboard.press('Tab');
			const skip = page.getByRole('link', { name: 'Skip to content' });
			await expect(skip).toBeFocused();
			// And the bar never takes focus for itself: give any deferred grab time
			// to run, in virtual time, then look again.
			await page.clock.runFor(1000);
			await settled(page);
			await expect(skip).toBeFocused();

			// Both buttons sit in the Tab order, next to each other, and Enter chooses.
			const accept = bar(page).getByRole('button', { name: 'Accept' });
			const necessary = bar(page).getByRole('button', { name: 'Necessary only' });
			await necessary.focus();
			await page.keyboard.press('Shift+Tab');
			await expect(accept).toBeFocused();
			await page.keyboard.press('Tab');
			await expect(necessary).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(bar(page)).toHaveCount(0);
		}
	);

	test('steps aside while an overlay is open', { tag: '@smoke' }, async ({ page }) => {
		await openWithBar(page);

		// The nav menu, rendered on every page.
		await page.getByRole('button', { name: 'Toggle navigation menu' }).click();
		await expect(bar(page)).toHaveCount(0);
		await page.getByRole('button', { name: 'Close navigation menu' }).click();
		await expect(bar(page)).toBeVisible();

		// The newsletter: the bar stays out of the way and leaves it its focus.
		await page.locator('footer').scrollIntoViewIfNeeded();
		await page.locator('footer').getByText('Subscribe to our newsletter').click();
		await expect(page.locator('#newsletter-email')).toBeVisible();
		await expect(bar(page)).toHaveCount(0);
		await page.clock.runFor(1000);
		expect(
			await page.evaluate(
				() => !!document.activeElement?.closest('[aria-label="Newsletter signup"]')
			)
		).toBe(true);
	});

	test(
		'leaves the last footer link clear after an overlay closes',
		{ tag: '@nightly' },
		async ({ page }) => {
			await openWithBar(page);
			// From the very bottom, opening and closing an overlay leaves the footer
			// clear of the bar (the space it holds stays while the overlay is up).
			const lastFooterLink = 'footer a >> nth=-1';
			await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
			await expect.poll(() => unobscured(page, lastFooterLink)).toBe(true);
			await page.getByRole('button', { name: 'Toggle navigation menu' }).click();
			await expect(bar(page)).toHaveCount(0);
			await settled(page);
			await page.getByRole('button', { name: 'Close navigation menu' }).click();
			await expect(bar(page)).toBeVisible();
			await settled(page);
			expect(
				await unobscured(page, lastFooterLink),
				'footer link under the bar after the menu'
			).toBe(true);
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
