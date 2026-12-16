import type { ConsentEvent } from '$lib/server/consent-tally';

/**
 * Counts one consent event in the site's aggregate daily tally: the bare event
 * name, sent to this site's own /api/notice. No identifier is attached and
 * nothing is stored on the device. Fire and forget: a lost count never affects
 * the visitor.
 */
export function tallyConsent(event: ConsentEvent): void {
	try {
		const body = new Blob([event], { type: 'text/plain' });
		if (navigator.sendBeacon?.('/api/notice', body)) return;
		fetch('/api/notice', { method: 'POST', body: event, keepalive: true }).catch(() => {});
	} catch {
		// No beacon and no fetch: the count is lost, nothing else happens.
	}
}
