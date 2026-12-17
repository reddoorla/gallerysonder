<script lang="ts">
	import { onMount } from 'svelte';
	import { writable } from 'svelte/store';
	import { getAppState } from '$lib/contexts/appState.svelte';
	import ContentWidth from './ContentWidth.svelte';
	import { fade } from 'svelte/transition';
	import { PRIVACY_PATH } from '$lib/privacy/policy';

	const appState = getAppState();

	export const cookieConsent = writable(false);

	const GTM_ID = 'GTM-5FVCTMK7';

	let showBar = $state(false);
	// An open overlay (nav menu, newsletter, lightbox, media modal) holds the body
	// scroll lock. The bar steps aside while one is open rather than competing on
	// z-index: the media modal renders inside #content-container's own stacking
	// context (z-index 1), so no z-index here could sit below it and still above
	// the page. The lock's owners are deliberately non-reactive (appState), so
	// this watches the lock's one visible effect, body overflow-y, instead.
	let overlayOpen = $state(false);
	let barHeight = $state(0);
	// True from the bar's fade-in starting to its fade-out ending, so after a
	// choice the space below is held until the bar has actually gone (the footer
	// does not slide under a half-faded bar). While an overlay hides the bar the
	// space stays (showBar): releasing it under the lock clamps the scroll, and
	// a visitor at the bottom came back to the footer under the bar.
	let barRendered = $state(false);
	let _hasConsented = $state(false);
	let gtmInjected = false;

	onMount(() => {
		const readLock = () => (overlayOpen = document.body.style.overflowY === 'hidden');
		readLock();
		const lockWatch = new MutationObserver(readLock);
		lockWatch.observe(document.body, { attributes: true, attributeFilter: ['style'] });

		const consent = localStorage.getItem('cookieConsent');
		if (consent !== null) {
			const accepted = consent === 'true';
			cookieConsent.set(accepted);
			_hasConsented = true;

			if (accepted) {
				loadAnalytics();
			}
		} else {
			// A bar, not a gate: the page keeps scrolling and stays clickable while
			// it is up, so nothing locks and focus is left where the visitor put it.
			// It is fixed to the viewport, so the 3s delay causes no layout jump.
			setTimeout(() => {
				showBar = true;
			}, 3000);
		}

		return () => lockWatch.disconnect();
	});

	// Reserve the bar's height at the end of the page while it is up, so the
	// footer's last links can be scrolled clear of it and a link that takes focus
	// is scrolled into view above it (scroll-padding), not left underneath.
	$effect(function reserveSpaceForBar() {
		const h = showBar || barRendered ? barHeight : 0;
		document.documentElement.style.scrollPaddingBottom = h ? `${h}px` : '';
		document.body.style.paddingBottom = h ? `${h}px` : '';
	});

	function initializeFacebookPixel() {
		if (!window.fbq) {
			const queue: unknown[][] = [];
			const fbqFn: NonNullable<Window['fbq']> = (...args: unknown[]) => {
				if (fbqFn.callMethod) {
					fbqFn.callMethod(...args);
				} else {
					fbqFn.queue.push(args);
				}
			};
			fbqFn.push = fbqFn;
			fbqFn.loaded = true;
			fbqFn.version = '2.0';
			fbqFn.queue = queue;
			window.fbq = fbqFn;
			if (!window._fbq) window._fbq = fbqFn;

			const script = document.createElement('script');
			script.async = true;
			script.src = 'https://connect.facebook.net/en_US/fbevents.js';
			const firstScript = document.getElementsByTagName('script')[0];
			firstScript.parentNode?.insertBefore(script, firstScript);
		}

		window.fbq('init', '1547698656610293');
		window.fbq('track', 'PageView');
	}

	function initializeGoogleTagManager() {
		if (gtmInjected) return;
		gtmInjected = true;

		const w = window as Window & { dataLayer?: Record<string, unknown>[] };
		w.dataLayer = w.dataLayer || [];
		w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });

		const script = document.createElement('script');
		script.async = true;
		script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
		const firstScript = document.getElementsByTagName('script')[0];
		firstScript.parentNode?.insertBefore(script, firstScript);
	}

	// Both trackers are consent-gated: nothing loads until the visitor accepts.
	function loadAnalytics() {
		initializeGoogleTagManager();
		initializeFacebookPixel();
	}

	function acceptCookies() {
		saveConsent(true);
		loadAnalytics();
		showBar = false;
	}

	function rejectCookies() {
		saveConsent(false);
		showBar = false;
	}

	function saveConsent(accepted: boolean) {
		localStorage.setItem('cookieConsent', accepted.toString());
		localStorage.setItem('cookieConsentDate', new Date().toISOString());
		cookieConsent.set(accepted);
		_hasConsented = true;
	}
</script>

{#if showBar && !overlayOpen}
	<!-- Non-blocking: no scroll lock, no backdrop, no focus trap, no aria-modal.
	     z-[25] puts it above page content; it is hidden while any overlay is
	     open (see overlayOpen). Rendered after <main> in the layout, so the skip
	     link stays the first Tab stop. -->
	<div
		class="fixed inset-x-0 bottom-0 z-[25] border-t border-black/15 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]"
		style="background-color: {appState.backgroundColor}; padding-bottom: env(safe-area-inset-bottom)"
		transition:fade
		role="region"
		aria-label="Cookie consent"
		bind:clientHeight={barHeight}
		onintrostart={() => (barRendered = true)}
		onoutroend={() => (barRendered = false)}
	>
		<ContentWidth
			class="flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-8 py-3 md:py-4"
		>
			<div class="text-sm md:text-base leading-snug">
				<p>We use cookies to track website usage and personalize content.</p>
				<p>
					Accept allows all cookies; Necessary only keeps just what the site needs to work.
					<a href={PRIVACY_PATH} class="underline [font-size:inherit]">Privacy Policy</a>
				</p>
			</div>

			<div class="flex flex-row flex-wrap gap-3 shrink-0">
				<button
					class="uppercase bump bg-black hover:bg-black/80 text-white px-4 py-2 md:p-3 font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
					onclick={acceptCookies}
				>
					Accept
				</button>
				<button
					class="uppercase bump bg-black hover:bg-black/80 text-white px-4 py-2 md:p-3 font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
					onclick={rejectCookies}
				>
					Necessary only
				</button>
			</div>
		</ContentWidth>
	</div>
{/if}

{#if $cookieConsent}
	<noscript>
		<img
			height="1"
			width="1"
			style="display:none"
			src="https://www.facebook.com/tr?id=1547698656610293&ev=PageView&noscript=1"
			alt=""
		/>
	</noscript>
{/if}
