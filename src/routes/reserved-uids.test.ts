import { expect, it, vi } from 'vitest';

vi.mock('$lib/prismicio', () => ({
	createClient: () => ({
		getAllByType: async () =>
			['about', 'privacy', 'slice-simulator', 'contact'].map((uid) => ({ uid }))
	})
}));

import { entries } from './[[preview=preview]]/[uid]/+page.server';

it("a Prismic page is not prerendered over an address of the site's own", async () => {
	expect(await entries()).toEqual([{ uid: 'about' }, { uid: 'contact' }]);
});
