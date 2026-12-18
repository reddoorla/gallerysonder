// Reddoor's default privacy policy, ported from reddoorla/reddoor-starter
// `src/routes/privacy` at 17bd9a9: the lawyer's 12-10 wording
// (reddoorla/reddoor-starter#255), which the 12-14 production check confirmed
// on four fleet sites. Sonder is not a starter clone, so the page, its values
// and its service list live here instead of in a `site-config.json` and a
// build-time service scan.
//
// Four service bullets exist only on this site: the Meta Pixel, Google Ads,
// Hotjar and Google Maps. The default has no wording for any of them. The first
// three load only after Accept (CookieConsent.svelte loads the Pixel and
// GTM-5FVCTMK7, whose container holds AW-17500681558 and Hotjar 6510906); the
// map on /contact loads without a choice. They were written in the default's
// own bullet patterns and are waiting on the lawyer (the operator's answer (a), the home base's
// decisions/2026-12-17-2314-sonder-privacy-default-gaps.md).

// Stays true until the lawyer approves the four new bullets and Carlo confirms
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
	hotjar: boolean;
	googleMaps: boolean;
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
// GTM-5FVCTMK7's tags, read from gtm.js on 2026-12-17 (the container is edited
// outside this repo, so re-read it when the site's tracking changes):
//   ga4         G-KF2C19YMQX, with form-submit events
//   googleAds   AW-17500681558 conversion tag and the conversion linker
//   hotjar      Hotjar site 6510906, on every page. Read 2026-12-17: it records every
//               session (rec_value 1.0). Keystroke capture is on, but Hotjar's
//               recording module (hj.privacy) still masks every input unless the
//               field carries data-hj-allow, and none here does, so typed entries
//               stay masked. Page text is not masked for emails or digits. A <select>
//               is not masked: its change listener sends the chosen value (the
//               inquiry form's "role" in Lightbox.svelte). Adding data-hj-allow
//               anywhere would change what this bullet must say.
//   metaPixel   Lead / Schedule / Contact / CompleteRegistration on form submits
// and in this repo:
//   metaPixel   CookieConsent.svelte, Pixel 1547698656610293 (PageView). Its
//               signals config (read 2026-12-17) has Automatic Advanced Matching
//               on (email, name, phone and more, hashed) and inferred button events.
//   googleMaps  ContentWidthMedia's map variation (google.com/maps/embed, /contact)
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
	hotjar: true,
	googleMaps: true,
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
