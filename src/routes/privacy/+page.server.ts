import * as env from '$app/env/public';
import { brandedTitle } from '$lib/site';
import {
	PRIVACY_POLICY_DRAFT,
	PRIVACY_VALUES,
	SITE_SERVICES,
	withRuntime
} from '$lib/privacy/policy';
import type { PageServerLoad } from './$types';

// Prerendered, unlike the starter's: netlify.toml's security headers
// (frame-ancestors, Referrer-Policy and the rest) reach prerendered files only,
// and a server-rendered /privacy went out without them. The Turnstile line reads
// the sitekey at build time, so a key change takes a rebuild, as it does for the
// form widget's own pages.
export const prerender = true;

export const load: PageServerLoad = () => ({
	meta_title: brandedTitle('Privacy Policy'),
	meta_description:
		'How the Gallery Sonder website collects, uses and shares information, the services it relies on, and how to ask about your data.',
	privacy: {
		...PRIVACY_VALUES,
		draft: PRIVACY_POLICY_DRAFT,
		services: withRuntime(SITE_SERVICES, { turnstileSiteKey: env.PUBLIC_TURNSTILE_SITE_KEY })
	}
});
