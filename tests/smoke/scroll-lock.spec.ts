// Guards the shared body-scroll lock in src/lib/contexts/appState.svelte.ts.
//
// The lock is OWNER-KEYED: it releases only once every holder has let go. That
// makes overlapping overlays correct (a closing one can no longer release a lock
// another still needs) but it also removes the old safety net, where any
// unlock() cleared the style regardless of who set it. A stranded key is now
// permanent, so every acquirer needs a guaranteed release path — these tests
// assert that for the lightbox, whose acquisition moved from GridImage (behind
// an uncancelled 500ms setTimeout that could re-lock after close) to Lightbox's
// own effect.
//
// They scroll with a real mouse wheel, so a lock that is nominally released but
// functionally stuck still fails.

import { test, expect, type Page } from '@playwright/test';
import { fixture } from './fixtures';

const hydrated = (page: Page) => page.locator('html[data-hydrated]').waitFor({ state: 'attached' });

const lightbox = (page: Page) => page.getByRole('dialog', { name: 'Artwork details' });
const lightboxCard = (page: Page) =>
	page.locator('button[aria-label^="View "]:not([aria-label="View full size"])').first();

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

/** The page answers the wheel. It is on its way from another page or an overlay, so a wheel event
 *  can come too early: turn it again until the page moves. */
async function expectScrolls(page: Page, message: string) {
	await expect(async () => {
		// Read anew each time, and only a rise counts: arriving on a page resets its scroll to 0.
		const before = await scrollY(page);
		await page.mouse.wheel(0, 600);
		await expect.poll(() => scrollY(page), { message, timeout: 1000 }).toBeGreaterThan(before);
	}).toPass({ timeout: 15_000 });
}

async function openLightbox(page: Page) {
	await page.goto((await fixture(page.request, 'credited exhibition')).path);
	await hydrated(page);
	await lightboxCard(page).scrollIntoViewIfNeeded();
	await lightboxCard(page).click();
}

test.describe('body scroll lock', () => {
	test.use({ viewport: { width: 1280, height: 1000 } });

	test.beforeEach(async ({ page }) => {
		await page.addInitScript(() => window.localStorage.setItem('cookieConsent', 'false'));
	});

	test(
		'the lightbox locks the page while open and releases it on close',
		{ tag: '@smoke' },
		async ({ page }) => {
			await openLightbox(page);
			await expect(lightbox(page)).toBeVisible();

			const before = await scrollY(page);
			const wheeled = page.evaluate(() =>
				new Promise((resolve) =>
					window.addEventListener('wheel', resolve, { once: true, capture: true })
				).then(() => {})
			);
			await page.mouse.wheel(0, 600);
			await wheeled;
			// The lightbox fades out before it is hidden, so a page that was going to scroll has.
			await page.keyboard.press('Escape');
			await expect(lightbox(page)).toBeHidden();
			expect(await scrollY(page), 'page scrolled behind an open lightbox').toBe(before);

			await expectScrolls(page, 'page still frozen after the lightbox closed');
		}
	);

	test(
		'closing the lightbox immediately after opening does not strand the lock',
		{ tag: '@nightly' },
		async ({ page }) => {
			// GridImage used to acquire the lock 500ms after the click, with no way to
			// cancel it — dismissing inside that window let the timer re-lock a page
			// that had already been released, freezing it with nothing on screen.
			await openLightbox(page);
			await page.waitForTimeout(80);
			await page.keyboard.press('Escape');
			await page.waitForTimeout(1200);

			await expectScrolls(
				page,
				'page frozen by a lock acquired after the overlay had already closed'
			);
		}
	);

	test(
		'navigating away with the media modal open releases its lock',
		{ tag: '@smoke' },
		async ({ page }) => {
			// ContentWidthMedia unmounts on navigation without closeModal ever running,
			// so its onDestroy is the only release path. Owner-keyed releasing means a
			// stranded key is never cleared incidentally by another overlay, so losing
			// this leaves the destination page permanently unscrollable.
			const { path } = await fixture(page.request, 'slideshow exhibition');
			await page.goto(path);
			await hydrated(page);

			const opener = page.getByRole('button', { name: /view full size/i }).first();
			await opener.scrollIntoViewIfNeeded();
			await opener.click();
			await expect.poll(() => page.evaluate(() => document.body.style.overflowY)).toBe('hidden');

			// Client-side navigation, not a reload — a reload would remount everything
			// and reset the lock regardless, hiding the bug. It must also be to a
			// DIFFERENT route, or nothing unmounts.
			await page.getByLabel('Toggle navigation menu').click();
			const link = page.locator(`#main-nav a[href^="/"]:not([href="/"], [href="${path}"])`).first();
			const href = await link.getAttribute('href');
			await link.click();
			await page.waitForURL(`**${href}`);
			await expect.poll(() => scrollY(page)).toBe(0);

			await expectScrolls(
				page,
				'destination page frozen by a lock the unmounted media modal never released'
			);
		}
	);
});
