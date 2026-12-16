import * as env from '$app/env/private';
import { handleConsentTally } from '$lib/server/consent-tally';
import type { RequestHandler } from './$types';

// The consent tally's beacon target (see $lib/server/consent-tally). POST-only;
// never prerendered.
export const prerender = false;

export const POST: RequestHandler = ({ request }) =>
	handleConsentTally(request, { url: env.FORMS_INGEST_URL, token: env.FORMS_INGEST_TOKEN });
