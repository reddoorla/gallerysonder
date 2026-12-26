import { createClient } from '$lib/prismicio';
import { resolveGalleries, resolveNameLists } from '$lib/utils/gallery';
import { brandedTitle } from '$lib/site';
import { error } from '@sveltejs/kit';

export async function load({ params, fetch, cookies, depends }) {
	depends('page:' + params.uid);

	const client = createClient({ fetch, cookies });
	const page = await client.getByUID('page', params.uid).catch(() => {
		throw error(404, 'Page not found');
	});

	await Promise.all([
		resolveGalleries(client, page.data.slices),
		resolveNameLists(client, page.data.slices)
	]);

	const titleLines = [
		page.data.title_line_one,
		page.data.title_line_two,
		page.data.title_line_three
	]
		.filter(Boolean)
		.join(' ')
		.trim();

	return {
		page,
		meta_description: page.data.meta_description,
		meta_title: brandedTitle(page.data.meta_title || titleLines),
		meta_image: page.data.meta_image.url
	};
}

// Addresses of the site's own: /slice-simulator, and /privacy once its page lands (#192). A Prismic
// page with one of these uids would fail every build: kit refuses an entry another route answers.
const RESERVED_UIDS = new Set(['privacy', 'slice-simulator']);

export async function entries() {
	const client = createClient();
	const pages = await client.getAllByType('page');
	return pages.filter((page) => !RESERVED_UIDS.has(page.uid)).map((page) => ({ uid: page.uid }));
}
