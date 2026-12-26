// The page the server sends must fit a phone before any script runs. A layout chosen from the window's
// width in JS cannot: it serves every phone its first guess (#143).

import { test, expect } from '@playwright/test';
import { isFilled } from '@prismicio/client';
import type { ImageGallerySlice } from '../../prismicio-types';
import { published } from './fixtures';

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	for (const width of [320, 390]) {
		test(`no text in a gallery is cut at ${width} wide`, { tag: '@nightly' }, async ({ page }) => {
			await page.setViewportSize({ width, height: 844 });
			await page.goto('/');

			const { read, cut } = await page
				.locator('section[data-slice-type="image_gallery"]')
				.evaluateAll((sections) => {
					const read: string[] = [];
					const cut: string[] = [];
					for (const section of sections) {
						const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
						for (let node = walker.nextNode(); node; node = walker.nextNode()) {
							const text = node.textContent?.trim();
							const range = document.createRange();
							range.selectNodeContents(node);
							const { left, right, width } = range.getBoundingClientRect();
							if (!text || !width) continue;
							read.push(text);
							let edge = window.innerWidth;
							for (let el = node.parentElement; el; el = el.parentElement)
								if (getComputedStyle(el).overflowX !== 'visible')
									edge = Math.min(edge, el.getBoundingClientRect().right);
							if (right > edge + 1 || left < -1) cut.push(text);
						}
					}
					return { read, cut };
				});
			expect(read.length, 'the home page has no gallery text to check').toBeGreaterThan(0);
			expect(cut, 'text that runs past its edge').toEqual([]);
		});
	}

	// Both of a list's layouts are in the page, and one shows: neither would lose the exhibition,
	// both would show it twice.
	test(
		'a list gallery shows each picture once at any width',
		{ tag: '@nightly' },
		async ({ page }) => {
			const lists = (await published(page.request, 'exhibit')).flatMap((doc) =>
				(doc.data.slices as { slice_type: string }[])
					.filter((slice): slice is ImageGallerySlice => slice.slice_type === 'image_gallery')
					.map(({ primary, items }, nth) => ({
						path: `/exhibitions/${doc.uid}`,
						nth,
						primary,
						items
					}))
					.filter(({ primary }) => primary.islist && !primary.hide && !primary.show_more_button)
					.filter(({ items }) => items.length > 1)
					.filter(({ items }) => items.every((item) => isFilled.image(item.image)))
			);
			const [list] = lists;
			expect(list, 'Prismic has no exhibition with a list gallery of pictures').toBeTruthy();
			const { path, nth, items } = list!;
			for (const width of [390, 768, 769, 1280]) {
				await page.setViewportSize({ width, height: 844 });
				await page.goto(path);
				const shown = await page
					.locator('section[data-slice-type="image_gallery"]')
					.nth(nth)
					.locator('img[src*="prismic"]')
					.evaluateAll((imgs) => imgs.filter((img) => img.getClientRects().length).length);
				expect(shown, `pictures on ${path} at ${width} wide`).toBe(items.length);
			}
		}
	);
});
