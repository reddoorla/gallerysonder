<script lang="ts">
	import { onMount } from 'svelte';
	import ContentWidth from '$lib/components/ContentWidth.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import { getAppState } from '$lib/contexts/appState.svelte';
	import { formatEffectiveDate, type PrivacyServices } from '$lib/privacy/policy';

	// The wording below is Reddoor's default (reddoor-starter, the lawyer's 12-10
	// edits), word for word, except the four bullets marked "Sonder only", which
	// await the lawyer. Do not edit the default's sentences here: a change to
	// them is a change to the fleet's policy and goes through the starter.

	interface Props {
		data: {
			privacy: {
				legalName?: string;
				contactEmail?: string;
				effectiveDate?: string;
				draft: boolean;
				services: PrivacyServices;
			};
		};
	}

	let { data }: Props = $props();

	const appState = getAppState();

	const p = $derived(data.privacy);
	const s = $derived(p.services);
	const owner = $derived(p.legalName?.trim() || '[client legal name]');
	const email = $derived(p.contactEmail?.trim() || '');
	const tracksAcrossSites = $derived(
		s.forms ||
			s.ga4 ||
			s.googleAds ||
			s.metaPixel ||
			s.hotjar ||
			s.googleMaps ||
			s.vimeo ||
			s.youtube ||
			s.googleFonts ||
			s.adobeFonts ||
			s.turnstile
	);
	// An expression, not an {#if}: Svelte trims the leading space inside a block,
	// which printed "messageand" (the starter's markup does, live on three sites).
	const turnstileClause = $derived(
		s.turnstile ? ' and is used to confirm the form came from a real browser' : ''
	);
	const effective = $derived(formatEffectiveDate(p.effectiveDate?.trim()) ?? '[effective date]');

	onMount(() => {
		// A page with no Prismic document behind it: use the site's default band
		// colour. Both values, because the band, the footer curve and the consent
		// bar read `backgroundColor`, which otherwise keeps the last page's colour.
		appState.backgroundColorDefault = '#E4EEEA';
		appState.backgroundColor = '#E4EEEA';
	});
</script>

<svelte:head>
	{#if p.draft}
		<!-- A draft policy is not for search results; the sitemap leaves it out too. -->
		<meta name="robots" content="noindex" />
	{/if}
</svelte:head>

{#snippet contact()}
	{#if email}
		<a href={`mailto:${email}`} class="underline [font-size:inherit]">{email}</a>
	{:else}
		<span>[privacy contact email]</span>
	{/if}
{/snippet}

<div class="flex flex-col">
	<article class="flex flex-col">
		<!-- A dark band to open on, as every other page opens on a dark hero: below
		     768px the nav is plain white (no blend mode), so on the light band its
		     menu button and logo disappeared. -->
		<div class="bg-black pt-40 md:pt-48 pb-12">
			<ContentWidth>
				<div class="max-w-2xl space-y-8 sm:pl-20">
					{#if p.draft}
						<p
							data-testid="privacy-draft"
							class="border-2 border-amber-600 bg-amber-50 rounded p-4 text-amber-900 font-semibold"
						>
							DRAFT: this policy has not yet been reviewed by a lawyer and is not final.
						</p>
					{/if}

					<header class="space-y-2">
						<h1 class="text-[2.25rem] leading-[1.15] m-0 text-white">Privacy Policy</h1>
						<p class="text-white">Effective {effective}</p>
					</header>
				</div>
			</ContentWidth>
		</div>

		<div style="background-color: {appState.backgroundColor}" class="pt-12 pb-[40vw]">
			<ContentWidth>
				<div class="max-w-2xl space-y-8 sm:pl-20">
					<p>
						{owner} ("we") runs this website. This policy generally explains what information the site
						collects, why, who else receives it, and some of the choices you have.
					</p>

					<section class="space-y-3">
						<h2 class="text-[1.375rem] leading-[1.3] m-0">What we collect</h2>
						{#if s.forms}
							<p>
								When you send us a form, we collect what you enter, such as your name, email
								address, phone number and message, and the address of the page you sent it from,
								including any campaign tags in that link. The IP address the form was sent from goes
								to Reddoor with your message{turnstileClause}. It is not saved with your message,
								except in a backup copy kept if our system cannot file the message normally.
							</p>
						{/if}
						<p>
							Each time you load a page, the servers that host this site record technical details
							about the request: your IP address, your browser and device type, the page requested,
							the referring page and the time.
						</p>
						{#if s.ga4}
							<p>
								We also measure how visitors use the site: which pages are viewed, for how long,
								from what kind of device, and your approximate location, derived from your IP
								address.
							</p>
						{/if}
					</section>

					<section class="space-y-3">
						<h2 class="text-[1.375rem] leading-[1.3] m-0">How we use it</h2>
						<ul class="list-disc pl-6 space-y-1 text-[18px] leading-[1.5] tracking-[0.25px]">
							{#if s.forms}
								<li>To answer your message, follow up on your request and filter out spam.</li>
							{/if}
							<li>To run the site, keep it secure and fix problems.</li>
							{#if s.ga4}
								<li>To understand how the site is used and improve it.</li>
							{/if}
						</ul>
						<p>
							We do not sell your personal information, nor do we knowingly provide it to anyone
							other than as described herein.
						</p>
					</section>

					<section class="space-y-3">
						<h2 class="text-[1.375rem] leading-[1.3] m-0">Who else receives it</h2>
						<p>
							We use the service providers below to run this site. Each receives the information
							described next to it.
						</p>
						<p data-testid="privacy-tracking">
							{#if tracksAcrossSites}
								Some of the services below may collect information about your online activities over
								time and across different websites. We do not control these service providers but
								the following is what we understand about their policies and practices.
							{:else}
								No other party collects information about your online activities over time and
								across different websites through this site.
							{/if}
						</p>
						<ul class="list-disc pl-6 space-y-2 text-[18px] leading-[1.5] tracking-[0.25px]">
							{#if s.forms}
								<li data-testid="service-forms">
									Form messages go to Reddoor, the agency that builds and maintains this site for
									us. Reddoor checks them for spam, stores them with its spam assessment in a
									database hosted by Turso, and uses Resend to email them to us and usually to send
									you a confirmation. Because Reddoor handles forms for other websites too, its spam
									check compares your email address and message with messages sent through those
									websites in the last 30 days, to catch the same message sent to many sites.
								</li>
							{/if}
							{#if s.turnstile}
								<li data-testid="service-turnstile">
									Cloudflare Turnstile checks that a form is sent by a person rather than a bot. To
									do that it reads signals from your browser, such as how the page was loaded and
									interacted with, and receives your IP address.
								</li>
							{/if}
							{#if s.newsletter}
								<li data-testid="service-newsletter">
									If you sign up for our newsletter, your name and email address are added to our
									mailing list, kept by the email service that sends the newsletter. They may also
									be passed, with the page you signed up from, to an automation service that
									connects that list to our other tools. Every newsletter has a link to unsubscribe.
								</li>
							{/if}
							{#if s.ga4}
								<li data-testid="service-ga4">
									Google Analytics measures how visitors use the site. Google sets cookies to tell
									one visit from the next and receives your IP address, device and browser details,
									and the pages you view. Google may collect information about your online
									activities over time and across different websites. The analytics account is
									managed by Reddoor, which uses it to prepare reports for us. You can opt out with
									Google's
									<a
										href="https://tools.google.com/dlpage/gaoptout"
										class="underline [font-size:inherit]"
									>
										browser add-on
									</a>.
								</li>
							{/if}
							<!-- Sonder only, awaiting the lawyer: not part of the default. -->
							{#if s.googleAds}
								<li data-testid="service-googleAds">
									Google Ads measures how people who click our ads on Google go on to use the site,
									so we can tell which ads work. It runs only if you choose Accept on the site's
									cookie bar. Google sets cookies that record the ad you came from and receives your
									IP address, device and browser details, and the pages you view. Google may collect
									information about your online activities over time and across different websites.
									You can control the ads Google shows you in
									<a href="https://myadcenter.google.com/" class="underline [font-size:inherit]">
										My Ad Center
									</a>.
								</li>
							{/if}
							<!-- Sonder only, awaiting the lawyer: not part of the default. -->
							{#if s.metaPixel}
								<li data-testid="service-metaPixel">
									The Meta Pixel, from Meta, the company that owns Facebook and Instagram, measures
									visits to the site so we can understand and improve our advertising on those
									services. It runs only if you choose Accept on the site's cookie bar. Meta sets
									cookies and receives your IP address, device and browser details, and the pages
									you view, and may connect them with a Facebook or Instagram account. When you send
									us an inquiry, an RSVP, a message or a newsletter sign-up, Meta is also told that
									you did, with the artwork, artist or exhibition it concerns, the role you chose on
									an inquiry and the number of guests on an RSVP. Meta also receives, in coded
									(hashed) form, the details you enter in the site's forms, such as your email
									address, name and phone number, so it can match your visit to a Facebook or
									Instagram account, and the text of buttons you click. Meta may collect information
									about your online activities over time and across different websites. You can
									control how Meta uses this information for ads in your Meta
									<a
										href="https://accountscenter.facebook.com/ad_preferences"
										class="underline [font-size:inherit]"
									>
										ad preferences
									</a>.
								</li>
							{/if}
							<!-- Sonder only, awaiting the lawyer: not part of the default. -->
							{#if s.hotjar}
								<li data-testid="service-hotjar">
									Hotjar records visits to the site so we can see what works on it: what you see on
									each page, where you click, how far you scroll, how the mouse moves and what you
									type into the site's forms, including your email address and phone number. It runs
									only if you choose Accept on the site's cookie bar. Hotjar sets cookies and
									receives your IP address, device and browser details, and the pages you view.
								</li>
							{/if}
							<!-- Sonder only, awaiting the lawyer: not part of the default. -->
							{#if s.googleMaps}
								<li data-testid="service-googleMaps">
									Some pages may show a map from Google Maps. Google receives your IP address when
									the map loads, and the map may set cookies.
								</li>
							{/if}
							{#if s.googleFonts}
								<li data-testid="service-googleFonts">
									Some fonts load from Google Fonts, so your browser sends your IP address to Google
									when a page loads.
								</li>
							{/if}
							{#if s.adobeFonts}
								<li data-testid="service-adobeFonts">
									Some fonts load from Adobe Fonts, so your browser sends your IP address to Adobe
									when a page loads.
								</li>
							{/if}
							{#if s.vimeo}
								<li data-testid="service-vimeo">
									Some pages may show video from Vimeo. Vimeo receives your IP address when the
									video loads, and its player may set cookies.
								</li>
							{/if}
							{#if s.youtube}
								<li data-testid="service-youtube">
									Some pages may show video from YouTube, which is owned by Google. YouTube receives
									your IP address when the video loads, and its player may set cookies.
								</li>
							{/if}
							{#if s.netlify}
								<li data-testid="service-netlify">
									Netlify hosts this site and keeps the request records described above.
								</li>
							{/if}
						</ul>
					</section>

					<section data-testid="privacy-dnt" class="space-y-3">
						<h2 class="text-[1.375rem] leading-[1.3] m-0">Do Not Track</h2>
						<p>
							Your browser may let you send a "Do Not Track" signal. There is no agreed standard for
							how a website should respond to it, so this site does not change what it collects when
							it receives one.
						</p>
					</section>

					<section class="space-y-3">
						<h2 class="text-[1.375rem] leading-[1.3] m-0">Children</h2>
						<p>
							This site is not meant for children under 13, and we do not knowingly collect their
							information.
						</p>
					</section>

					<section class="space-y-3">
						<h2 class="text-[1.375rem] leading-[1.3] m-0">Your choices</h2>
						<p>
							To ask what information we hold about you, or to ask us to correct or delete it, email
							{@render contact()}.
						</p>
					</section>

					<section class="space-y-3">
						<h2 class="text-[1.375rem] leading-[1.3] m-0">Changes to this policy</h2>
						<p>
							If we change this policy, we will post the new version on this page and update the
							effective date above.
						</p>
					</section>
				</div>
			</ContentWidth>
		</div>
	</article>

	<Footer />
</div>
