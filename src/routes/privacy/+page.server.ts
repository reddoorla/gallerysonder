import * as env from '$app/env/public';
import { brandedTitle } from '$lib/site';
import {
	PRIVACY_POLICY_DRAFT,
	PRIVACY_VALUES,
	SITE_SERVICES,
	withRuntime
} from '$lib/privacy/policy';
import type { PageServerLoad } from './$types';

// Rendered per request, as in the starter: whether Turnstile is listed depends
// on the sitekey set in Netlify, which a prerender would freeze.
export const prerender = false;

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
