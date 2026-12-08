import { createClient } from '$lib/prismicio';
import { redirectRenamedUid } from '$lib/server/uid-alias';
import { resolveGalleries, resolveNameLists } from '$lib/utils/gallery';
import { brandedTitle } from '$lib/site';
import { error } from '@sveltejs/kit';

export async function load({ params, url, fetch, cookies, depends }) {
	depends('page:' + params.uid);

	const client = createClient({ fetch, cookies });
	const page = await client.getByUID('exhibit', params.uid).catch(() => {
		throw error(404, 'Exhibition not found');
	});

	redirectRenamedUid(url, params.uid, page.uid);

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
	const pages = await client.getAllByType('exhibit');
	return pages.map((page) => {
		return { uid: page.uid };
	});
}
