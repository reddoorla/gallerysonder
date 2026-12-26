import { expect, it, vi } from 'vitest';

vi.mock('$lib/prismicio', () => ({
	createClient: () => ({
		getAllByType: async () => ['about', 'privacy', 'contact'].map((uid) => ({ uid }))
	})
}));

import { entries } from './[[preview=preview]]/[uid]/+page.server';

it("a Prismic page called privacy is not prerendered over the site's own /privacy", async () => {
	expect(await entries()).toEqual([{ uid: 'about' }, { uid: 'contact' }]);
});
