// Guards the privacy policy page: Reddoor's default (the starter's, with the
// lawyer's 12-10 wording) plus Sonder's Meta Pixel, Google Ads, Hotjar and Google
// Maps bullets.
// Status, hydration and axe for /privacy come from routes.ts; this covers how a
// visitor reaches it and what it tells search engines.

import { test, expect } from '@playwright/test';
import { PRIVACY_POLICY_DRAFT } from '../../src/lib/privacy/policy';

test('the footer links to the privacy policy', { tag: '@smoke' }, async ({ page }) => {
	await page.goto('/');
	const link = page.locator('footer').getByRole('link', { name: 'Privacy Policy' });
	await expect(link).toHaveAttribute('href', '/privacy');
	await link.click();
	await expect(page).toHaveURL(/\/privacy$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible();
});

test('the privacy page has its own title and description', { tag: '@smoke' }, async ({ page }) => {
	await page.goto('/privacy');
	await expect(page).toHaveTitle('Privacy Policy | Gallery Sonder');
	const description = await page.locator('meta[name="description"]').getAttribute('content');
	expect(description).toMatch(/Gallery Sonder website collects/);
});

test(
	'the privacy page stays out of search while it is a draft',
	{ tag: '@smoke' },
	async ({ page, request }) => {
		await page.goto('/privacy');
		const robots = page.locator('meta[name="robots"]');
		const sitemap = await (await request.get('/sitemap.xml')).text();
		if (PRIVACY_POLICY_DRAFT) {
			await expect(page.getByTestId('privacy-draft')).toBeVisible();
			await expect(robots).toHaveAttribute('content', /noindex/);
			expect(sitemap).not.toContain('/privacy</loc>');
		} else {
			await expect(page.getByTestId('privacy-draft')).toHaveCount(0);
			await expect(robots).toHaveCount(0);
			expect(sitemap).toContain('/privacy</loc>');
		}
	}
);

test('the policy names the trackers the site loads', { tag: '@smoke' }, async ({ page }) => {
	await page.goto('/privacy');
	for (const id of [
		'ga4',
		'googleAds',
		'metaPixel',
		'hotjar',
		'googleMaps',
		'forms',
		'newsletter',
		'netlify'
	]) {
		await expect(page.getByTestId(`service-${id}`), id).toBeVisible();
	}
});
