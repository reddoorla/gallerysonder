// Picks the Prismic documents the tests run on, at run time. The suite reads whatever is
// published when it runs, so a test that names a document goes red on somebody else's PR the day an
// editor unpublishes or renames it (#110). When nothing published fits, the test fails here and
// names the missing fixture.

import { expect, type APIRequestContext } from '@playwright/test';
import { isFilled } from '@prismicio/client';
import type {
	AllDocumentTypes,
	ArtistDocument,
	ArtworkDocument,
	ExhibitDocument,
	ImageGallerySlice
} from '../../prismicio-types';
import { artistHasPublicPage } from '../../src/lib/utils/prismic';

const PRISMIC_API = 'https://gallerysonder.cdn.prismic.io/api/v2';

export type Fixture = { path: string; uid: string; /** An artist's name. */ name: string };

/** Every published document of a type, straight from the CMS, first published first. */
export async function published<T extends AllDocumentTypes['type']>(
	request: APIRequestContext,
	type: T
) {
	type Doc = Extract<AllDocumentTypes, { type: T }>;
	const meta = await (await request.get(PRISMIC_API)).json();
	const ref = meta.refs.find((r: { isMasterRef: boolean }) => r.isMasterRef).ref;
	const docs: Doc[] = [];
	for (let page = 1; ; page++) {
		const res = await request.get(`${PRISMIC_API}/documents/search`, {
			params: {
				ref,
				q: `[[at(document.type,"${type}")]]`,
				orderings: '[document.first_publication_date]',
				pageSize: 100,
				page
			}
		});
		const body = await res.json();
		docs.push(...body.results);
		if (page >= body.total_pages) break;
	}
	return docs;
}

/** The ids of the artworks a page's galleries open in the lightbox; null for a tile with none. */
const openArtworks = (doc: ArtistDocument | ExhibitDocument) =>
	(doc.data.slices as ExhibitDocument['data']['slices'][number][])
		.filter((slice): slice is ImageGallerySlice => slice.slice_type === 'image_gallery')
		.filter((slice) => slice.primary.will_open && !slice.primary.hide)
		.flatMap((slice) => slice.items)
		.filter((item) => !isFilled.link(item.link))
		.map((item) => (isFilled.contentRelationship(item.artwork) ? item.artwork.id : null));

const artistIds = (artworks: ArtworkDocument[]) =>
	new Map(
		artworks.map(({ id, data }) => [
			id,
			isFilled.contentRelationship(data.artist) ? data.artist.id : null
		])
	);

/** An artist whose first tile is an artwork of their own, with the title and year the inquiry sends. */
async function artist(request: APIRequestContext) {
	const [artists, artworks] = await Promise.all([
		published(request, 'artist'),
		published(request, 'artwork')
	]);
	return artists.find((doc) => {
		const [id] = openArtworks(doc);
		const first = artworks.find((artwork) => artwork.id === id)?.data;
		return (
			doc.data.full_name &&
			first?.title &&
			first.year &&
			isFilled.contentRelationship(first.artist) &&
			first.artist.id === doc.id
		);
	});
}

/** An exhibition that credits an artist on every artwork: both artists with a page and artists
 *  without one, if any exhibition mixes them. */
async function creditedExhibition(request: APIRequestContext) {
	const [exhibitions, artists, artworks] = await Promise.all([
		published(request, 'exhibit'),
		published(request, 'artist'),
		published(request, 'artwork')
	]);
	const artistOf = artistIds(artworks);
	const hasPage = new Map(artists.map(({ id, data }) => [id, artistHasPublicPage(data)]));
	const credited = exhibitions
		.map((doc) => ({
			doc,
			pages: openArtworks(doc).map((id) => hasPage.get(artistOf.get(id ?? '') ?? ''))
		}))
		.filter(({ pages }) => pages.length > 0 && !pages.includes(undefined));
	const mixed = credited.find(({ pages }) => pages.includes(true) && pages.includes(false));
	return (mixed ?? credited[0])?.doc;
}

const FIXTURES = {
	rsvp: {
		needs: 'a published rsvp',
		route: '/rsvp/',
		pick: async (request: APIRequestContext) => (await published(request, 'rsvp'))[0]
	},
	essay: {
		needs: 'a published essay',
		route: '/essays/',
		pick: async (request: APIRequestContext) => (await published(request, 'essay'))[0]
	},
	exhibition: {
		needs: 'a published exhibition',
		route: '/exhibitions/',
		pick: async (request: APIRequestContext) => (await published(request, 'exhibit'))[0]
	},
	'credited exhibition': {
		needs: 'an exhibition whose lightbox credits an artist on every artwork',
		route: '/exhibitions/',
		pick: creditedExhibition
	},
	'slideshow exhibition': {
		needs: 'an exhibition that shows a slideshow',
		route: '/exhibitions/',
		pick: async (request: APIRequestContext) =>
			(await published(request, 'exhibit')).find((doc) =>
				doc.data.slices.some(
					(slice) =>
						slice.slice_type === 'video_block' &&
						slice.variation === 'slideshow' &&
						!slice.primary.hide
				)
			)
	},
	artist: {
		needs: 'an artist whose page opens with an artwork of their own that has a title and a year',
		route: '/artists/',
		pick: artist
	}
};

export type FixtureKind = keyof typeof FIXTURES;

const picked = new Map<FixtureKind, Promise<Fixture>>();

export function fixture(request: APIRequestContext, kind: FixtureKind): Promise<Fixture> {
	const pick = async () => {
		const { needs, route, pick } = FIXTURES[kind];
		const doc = await pick(request);
		expect(
			doc,
			`the "${kind}" fixture is missing: Prismic has no ${needs.replace(/^an? /, '')}`
		).toBeTruthy();
		const path = `${route}${doc!.uid}`;
		expect((await request.get(path)).status(), `the "${kind}" fixture, ${path}, should load`).toBe(
			200
		);
		const name = doc!.type === 'artist' ? (doc!.data.full_name ?? '') : '';
		return { path, uid: doc!.uid!, name };
	};
	if (!picked.has(kind)) picked.set(kind, pick());
	return picked.get(kind)!;
}

/** The address of a route list's entry: a path as it is, a fixture's kind as the page it picks. */
export async function pathOf(request: APIRequestContext, target: string): Promise<string> {
	return target.startsWith('/') ? target : (await fixture(request, target as FixtureKind)).path;
}
