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

export async function entries() {
	const client = createClient();
	const pages = await client.getAllByType('page');
	// /privacy belongs to a page of the site's own. A Prismic page with that uid would fail every
	// build: kit refuses an entry that another route answers.
	return pages.filter((page) => page.uid !== 'privacy').map((page) => ({ uid: page.uid }));
}
