// The page the server sends must fit a phone before any script runs. A layout chosen from the window's
// width in JS cannot: it serves every phone its first guess (#143).

import { test, expect } from '@playwright/test';
import { published } from './fixtures';

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	for (const width of [320, 390]) {
		test(`no text in a gallery is cut at ${width} wide`, { tag: '@nightly' }, async ({ page }) => {
			const [home] = (await published(page.request, 'page')).filter((doc) => doc.uid === 'home');
			expect(home, 'Prismic has no page called home').toBeTruthy();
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
});
