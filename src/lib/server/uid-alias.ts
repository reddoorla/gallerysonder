import { redirect } from '@sveltejs/kit';

export function redirectRenamedUid(
	requestUrl: URL,
	requestedUid: string,
	currentUid: string | null
): void {
	if (!currentUid || currentUid === requestedUid) {
		return;
	}
	const currentPathname: string = requestUrl.pathname.replace(/[^/]+\/?$/, currentUid);
	throw redirect(301, currentPathname);
}
