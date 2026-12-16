// Aggregate consent tally: the site's side.
//
// The browser posts one bare event name ("shown", "accept" or "necessary") to
// this site's own /api/notice. The site forwards just that name, server to
// server, to the fleet's form-ingest function, which adds one to a per-day
// count for this site. Nothing else travels: no IP, user agent, referrer,
// cookie or ID is read, forwarded, stored or logged here. The browser sets
// nothing on the device for it.
//
// The path is deliberately neutral ("notice", not "analytics" or "track"), so
// content blockers are less likely to drop it and skew the counts.

export const CONSENT_EVENTS = ['shown', 'accept', 'necessary'] as const;
export type ConsentEvent = (typeof CONSENT_EVENTS)[number];

/** The longest body worth reading: the longest event name, with room to spare. */
export const MAX_BODY_BYTES = 32;

export function parseConsentEvent(raw: string): ConsentEvent | null {
	const v = raw.trim();
	return (CONSENT_EVENTS as readonly string[]).includes(v) ? (v as ConsentEvent) : null;
}

/** Reads at most `max` bytes of the body; null when it is longer. */
export async function readCapped(request: Request, max = MAX_BODY_BYTES): Promise<string | null> {
	const declared = Number(request.headers.get('content-length') ?? '0');
	if (declared > max) return null;
	if (!request.body) return '';
	const reader = request.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > max) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	const all = new Uint8Array(size);
	let at = 0;
	for (const c of chunks) {
		all.set(c, at);
		at += c.byteLength;
	}
	return new TextDecoder().decode(all);
}

type Config = { url?: string; token?: string };
type Fetch = (input: string, init: RequestInit) => Promise<Response>;

/**
 * Handles one beacon. The browser always gets an empty 204 for a valid event,
 * whether or not the forward succeeds: a count that fails to arrive is lost,
 * never retried, and never surfaces to the visitor. Unset config (dev, CI, a
 * preview without the variables) drops the event silently.
 */
export async function handleConsentTally(
	request: Request,
	config: Config,
	fetchFn: Fetch = fetch
): Promise<Response> {
	const body = await readCapped(request);
	if (body === null) return new Response(null, { status: 413 });
	const event = parseConsentEvent(body);
	if (!event) return new Response(null, { status: 400 });
	if (config.url && config.token) {
		try {
			await fetchFn(config.url, {
				method: 'POST',
				headers: { 'content-type': 'application/json', 'x-forms-token': config.token },
				body: JSON.stringify({ _consentTally: event })
			});
		} catch {
			// Lost count; deliberately not logged (nothing about the request is).
		}
	}
	return new Response(null, { status: 204 });
}
