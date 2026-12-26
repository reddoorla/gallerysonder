import { describe, it, expect, afterEach, beforeAll, vi } from 'vitest';
import { render, cleanup } from '@testing-library/svelte';
import { createRawSnippet, tick } from 'svelte';
import { beforeNavigate, goto } from '$app/navigation';
import type { NavDocument } from '../../prismicio-types';

vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	beforeNavigate: vi.fn(),
	onNavigate: vi.fn(),
	goto: vi.fn(() => Promise.resolve()),
	refreshAll: vi.fn(() => Promise.resolve())
}));
vi.mock('$app/state', () => ({
	page: { data: {}, url: new URL('https://example.com/'), params: {}, status: 200 }
}));
vi.mock('$app/env/public', () => ({ PUBLIC_TURNSTILE_SITE_KEY: undefined }));

const page = createRawSnippet(() => ({ render: () => '<p>page</p>' }));

if (typeof Element.prototype.animate !== 'function') {
	Element.prototype.animate = function () {
		return {
			cancel() {},
			finish() {},
			onfinish: null,
			currentTime: 0,
			playState: 'finished'
		} as unknown as Animation;
	};
}

const data = { nav: { data: { links: [] } } as unknown as NavDocument };

function setPreviewCookie(active: boolean) {
	document.cookie = active
		? 'io.prismic.preview=https%3A%2F%2Fexample.prismic.io; path=/'
		: 'io.prismic.preview=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
}

afterEach(() => {
	cleanup();
	setPreviewCookie(false);
	vi.mocked(goto).mockClear();
	vi.mocked(beforeNavigate).mockClear();
});

function endPreview(path: string) {
	window.history.replaceState(null, '', path);
	window.dispatchEvent(new CustomEvent('prismicPreviewEnd', { cancelable: true }));
}

// The first import compiles the whole root layout, which takes most of a minute on a slow machine.
let Layout: typeof import('./+layout.svelte').default;
beforeAll(async () => {
	Layout = (await import('./+layout.svelte')).default;
}, 180_000);

describe('ending a Prismic preview on SvelteKit 3', () => {
	it("navigates with kit 3's options: reset false, never noScroll or keepFocus", async () => {
		setPreviewCookie(true);
		render(Layout, { data, children: page });
		await tick();
		endPreview('/preview/about');

		expect(goto).toHaveBeenCalledTimes(1);
		const [url, opts] = vi.mocked(goto).mock.calls[0];
		expect(String(url)).toBe(`${window.location.origin}/about`);
		expect(opts).toMatchObject({ reset: false, refreshAll: true });
		expect(opts).not.toHaveProperty('noScroll');
		expect(opts).not.toHaveProperty('keepFocus');
	});

	it('strips a bare /preview to the home page', async () => {
		setPreviewCookie(true);
		render(Layout, { data, children: page });
		await tick();
		endPreview('/preview');

		expect(String(vi.mocked(goto).mock.calls[0][0])).toBe(`${window.location.origin}/`);
	});

	it('mounts nothing that listens when there is no preview cookie', async () => {
		render(Layout, { data, children: page });
		await tick();
		endPreview('/about');

		expect(goto).not.toHaveBeenCalled();
	});

	// PrismicPreview sends a link followed inside a preview back under /preview. Its own way out must
	// not be treated the same.
	it('lets its own navigation out of /preview through, and turns back a followed link', async () => {
		setPreviewCookie(true);
		render(Layout, { data, children: page });
		await tick();
		const cancel = vi.fn();
		const leave = () => {
			const navigation = {
				from: { params: { preview: 'preview' }, url: new URL('https://example.com/preview/about') },
				to: { params: {}, url: new URL('https://example.com/about') },
				cancel
			};
			for (const [callback] of vi.mocked(beforeNavigate).mock.calls) callback(navigation as never);
		};

		endPreview('/preview/about');
		leave();
		expect(cancel).not.toHaveBeenCalled();
		leave();
		expect(cancel).toHaveBeenCalledTimes(1);
	});
});
