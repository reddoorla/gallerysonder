import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/svelte';
import PrivacyPage from './+page.svelte';
import {
	PRIVACY_POLICY_DRAFT,
	SITE_SERVICES,
	withRuntime,
	type PrivacyServices
} from '$lib/privacy/policy';

// The page mounts the shared Footer, which reads the nav off `page.data` and the
// colour off the app-state context the root layout normally sets.
vi.mock('$app/state', () => ({
	page: { data: {}, url: new URL('https://example.com/privacy'), params: {}, status: 200 }
}));
vi.mock('$lib/contexts/appState.svelte', async (importActual) => {
	const actual = await importActual<typeof import('$lib/contexts/appState.svelte')>();
	// Created inside the first component that asks: it registers an onMount.
	let state: ReturnType<typeof actual.createAppState> | undefined;
	return { ...actual, getAppState: () => (state ??= actual.createAppState()) };
});

afterEach(() => cleanup());

const NONE: PrivacyServices = {
	forms: false,
	turnstile: false,
	newsletter: false,
	ga4: false,
	googleAds: false,
	metaPixel: false,
	hotjar: false,
	googleMaps: false,
	googleFonts: false,
	adobeFonts: false,
	vimeo: false,
	youtube: false,
	netlify: false
};

const page = (services: Partial<PrivacyServices> = {}, values: Record<string, unknown> = {}) =>
	render(PrivacyPage, {
		props: {
			data: {
				privacy: {
					legalName: 'Example Gallery, LLC',
					contactEmail: 'privacy@example.com',
					effectiveDate: '2026-10-04',
					draft: true,
					services: { ...NONE, ...services },
					...values
				}
			}
		} as never
	});

const text = (c: HTMLElement) => c.textContent?.replace(/\s+/g, ' ') ?? '';
// Only the policy, not the footer the page also mounts.
const article = (c: HTMLElement) => c.querySelector('article') as HTMLElement;

describe('the privacy page (the starter default)', () => {
	it('renders the per-site values', () => {
		const { container } = page();
		expect(text(container)).toContain('Example Gallery, LLC');
		expect(text(container)).toContain('October 4, 2026');
		const mail = container.querySelector('a[href="mailto:privacy@example.com"]');
		expect(mail?.textContent).toContain('privacy@example.com');
	});

	it('shows a visible placeholder for every value a site has not filled', () => {
		const { container } = page({}, { legalName: '', contactEmail: '', effectiveDate: '' });
		expect(text(container)).toContain('[client legal name]');
		expect(text(container)).toContain('[privacy contact email]');
		expect(text(container)).toContain('[effective date]');
		expect(article(container).querySelector('a[href^="mailto:"]')).toBeNull();
	});

	it('is marked DRAFT while legal review is outstanding', () => {
		const { getByTestId } = page();
		expect(getByTestId('privacy-draft').textContent).toMatch(/DRAFT/);
	});

	it('drops the DRAFT notice only when the flag is cleared', () => {
		expect(page({}, { draft: false }).queryByTestId('privacy-draft')).toBeNull();
	});

	it('asks search engines not to index it only while it is a draft', () => {
		page();
		expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
			'noindex'
		);
		cleanup();
		page({}, { draft: false });
		expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
	});

	it('says how the site answers Do Not Track', () => {
		const dnt = page({ ga4: true }).getByTestId('privacy-dnt');
		expect(dnt.querySelector('h2')?.textContent).toBe('Do Not Track');
		expect(text(dnt)).toMatch(/does not change what it collects/);
	});

	it('renders exactly the services that are switched on', () => {
		for (const id of Object.keys(NONE) as (keyof PrivacyServices)[]) {
			const { container } = page({ [id]: true });
			const shown = [...container.querySelectorAll("[data-testid^='service-']")].map((el) =>
				el.getAttribute('data-testid')
			);
			expect(shown, id).toEqual([`service-${id}`]);
			cleanup();
		}
	});

	it('answers whether others track visitors across sites, whatever is switched on', () => {
		expect(text(page().getByTestId('privacy-tracking'))).toMatch(/No other party/);
		cleanup();
		for (const id of [
			'forms',
			'ga4',
			'googleAds',
			'metaPixel',
			'hotjar',
			'googleMaps',
			'vimeo',
			'youtube',
			'googleFonts',
			'adobeFonts',
			'turnstile'
		]) {
			expect(text(page({ [id]: true }).getByTestId('privacy-tracking')), id).toMatch(
				/may collect information about your online activities over time/
			);
			cleanup();
		}
	});

	it("carries the lawyer's three wording edits (12-10 review)", () => {
		const t = text(page({ ga4: true }).container);
		expect(t).toContain(
			'This policy generally explains what information the site collects, why, who else receives it, and some of the choices you have.'
		);
		expect(t).toContain(
			'We do not sell your personal information, nor do we knowingly provide it to anyone other than as described herein.'
		);
		expect(t).toContain(
			'over time and across different websites. We do not control these service providers but the following is what we understand about their policies and practices.'
		);
	});

	it('says it does not control the service providers only where some of them track across sites', () => {
		expect(text(page().container)).not.toContain('We do not control these service providers');
	});

	it('names the real-browser check only when Turnstile is on', () => {
		expect(text(page({ forms: true }).container)).not.toMatch(/confirm the form came from a real/);
		cleanup();
		expect(text(page({ forms: true, turnstile: true }).container)).toMatch(
			// Words, not just the clause: the starter's markup printed "messageand".
			/your message and is used to confirm the form came from a real browser\./
		);
	});
});

describe("Sonder's own bullets (awaiting the lawyer)", () => {
	it('tells the visitor which form details reach Meta', () => {
		const li = text(page({ metaPixel: true }).getByTestId('service-metaPixel'));
		expect(li).toMatch(/inquiry, an RSVP, a message or a newsletter sign-up/);
		expect(li).toMatch(/artwork, artist or exhibition/);
		expect(li).toMatch(/hashed\) form, the details you enter/);
	});

	it('describes Hotjar and its consent gate', () => {
		const li = text(page({ hotjar: true }).getByTestId('service-hotjar'));
		expect(li).toMatch(/Hotjar/);
		expect(li).toMatch(/records visits/);
		// Hotjar sends every <select> change unmasked (the inquiry form's role).
		expect(li).toMatch(/choices you make in the site's drop-down menus/);
		// Hotjar masks every input unless a field carries data-hj-allow; none does.
		expect(li).not.toMatch(/what you (type|enter)|keystroke|email address|phone number/i);
		expect(li).toMatch(/only if you choose Accept/);
	});

	it('describes the Google Maps embed without claiming a consent gate it does not have', () => {
		const li = text(page({ googleMaps: true }).getByTestId('service-googleMaps'));
		expect(li).toMatch(/Google Maps/);
		expect(li).not.toMatch(/Accept/);
	});

	it('describes the Meta Pixel, its cross-site collection and its consent gate', () => {
		const li = text(page({ metaPixel: true }).getByTestId('service-metaPixel'));
		expect(li).toMatch(/Meta Pixel/);
		expect(li).toMatch(/only if you choose Accept/);
		expect(li).toMatch(/across different websites/);
	});

	it('describes Google Ads, its cross-site collection and its consent gate', () => {
		const li = text(page({ googleAds: true }).getByTestId('service-googleAds'));
		expect(li).toMatch(/Google Ads/);
		expect(li).toMatch(/only if you choose Accept/);
		expect(li).toMatch(/across different websites/);
	});
});

describe("Sonder's declared services", () => {
	it('lists every service this site runs', () => {
		const s = withRuntime(SITE_SERVICES, { turnstileSiteKey: '' });
		for (const id of [
			'forms',
			'newsletter',
			'ga4',
			'googleAds',
			'metaPixel',
			'hotjar',
			'googleMaps',
			'adobeFonts',
			'vimeo',
			'netlify'
		] as const) {
			expect(s[id], id).toBe(true);
		}
	});

	it('lists Turnstile only when a sitekey is set', () => {
		expect(withRuntime(SITE_SERVICES, { turnstileSiteKey: ' ' }).turnstile).toBe(false);
		expect(withRuntime(SITE_SERVICES, { turnstileSiteKey: '0x4AAA' }).turnstile).toBe(true);
	});

	it('is still a draft', () => {
		// Flip this with the lawyer's approval and Carlo's values, not before.
		expect(PRIVACY_POLICY_DRAFT).toBe(true);
	});
});
