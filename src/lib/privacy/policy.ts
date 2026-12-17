// Reddoor's default privacy policy, ported from reddoorla/reddoor-starter
// `src/routes/privacy` at 17bd9a9: the lawyer's 12-10 wording
// (reddoorla/reddoor-starter#255), which the 12-14 production check confirmed
// on four fleet sites. Sonder is not a starter clone, so the page, its values
// and its service list live here instead of in a `site-config.json` and a
// build-time service scan.
//
// Two service bullets exist only on this site: the Meta Pixel and Google Ads.
// The default has no wording for either, and Sonder runs both after Accept
// (CookieConsent.svelte loads the Pixel and GTM-5FVCTMK7, whose container holds
// AW-17500681558). They were written in the GA4 bullet's pattern and are
// waiting on the lawyer (the operator's answer (a), the home base's
// decisions/2026-12-17-2314-sonder-privacy-default-gaps.md).

// Stays true until the lawyer approves the two new bullets and Carlo confirms
// the legal name and privacy email. While true the page shows the DRAFT notice,
// is `noindex`, and is left out of the sitemap.
export const PRIVACY_POLICY_DRAFT = true;

export const PRIVACY_PATH = '/privacy';

export type PrivacyValues = {
	legalName?: string;
	contactEmail?: string;
	/** YYYY-MM-DD, the day the final policy goes live. */
	effectiveDate?: string;
};

// Empty on purpose: each prints the template's bracketed placeholder until it
// is confirmed. Candidates, for Carlo to confirm: "Gallery Sonder" (the only
// name the site, its schema and its Google listing use; no California filing
// under it was found) and info@gallerysonder.com (the footer's only email).
export const PRIVACY_VALUES: PrivacyValues = {
	legalName: '',
	contactEmail: '',
	effectiveDate: ''
};

export type PrivacyServices = {
	forms: boolean;
	turnstile: boolean;
	newsletter: boolean;
	ga4: boolean;
	googleAds: boolean;
	metaPixel: boolean;
	googleFonts: boolean;
	adobeFonts: boolean;
	vimeo: boolean;
	youtube: boolean;
	netlify: boolean;
};

// What this site runs, read from the repo on 2026-12-17. The starter derives
// this list from the build; here it is declared, so a service added to or
// removed from the site has to be changed here too.
//   forms       src/routes/api/forms (createIngestEndpoint)
//   newsletter  NewsletterSignup / Lightbox post formType "newsletter" (Mailchimp)
//   ga4         GTM-5FVCTMK7 holds G-KF2C19YMQX
//   googleAds   GTM-5FVCTMK7 holds AW-17500681558 and the conversion linker
//   metaPixel   CookieConsent.svelte, Pixel 1547698656610293
//   adobeFonts  src/app.html loads use.typekit.net
//   vimeo       ContentWidthMedia embeds player.vimeo.com
//   netlify     @sveltejs/adapter-netlify
// Turnstile is decided at runtime, as in the starter: only when a sitekey is set.
export const SITE_SERVICES: Omit<PrivacyServices, 'turnstile'> = {
	forms: true,
	newsletter: true,
	ga4: true,
	googleAds: true,
	metaPixel: true,
	googleFonts: false,
	adobeFonts: true,
	vimeo: true,
	youtube: false,
	netlify: true
};

export function withRuntime(
	build: Omit<PrivacyServices, 'turnstile'>,
	runtime: { turnstileSiteKey?: string }
): PrivacyServices {
	return { ...build, turnstile: build.forms && !!runtime.turnstileSiteKey?.trim() };
}

export function formatEffectiveDate(iso: string | undefined): string | null {
	if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
	const date = new Date(`${iso}T00:00:00Z`);
	if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
	return date.toLocaleDateString('en-US', {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		timeZone: 'UTC'
	});
}
