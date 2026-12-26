// The four visitor forms (contact, inquiry, newsletter, rsvp) as the fleet
// sees them: real <form>s whose `required` fields block an empty submit, a
// `/api/forms` payload pinned field by field, a GA4 dataLayer push that waits
// for a 2xx, and the `testMode` marker the nightly form-e2e probe injects.
//
// Until 2026-09-30 the visible fields sat outside any <form> and were copied
// into hidden Netlify-era stubs in +layout.svelte. The payloads asserted here
// were captured from that implementation before it was removed, so a change to
// any key or value is a change to what the database, the notification email
// and the Mailchimp fanout receive.
//
// Every `/api/forms` call is intercepted; nothing here reaches the ingest.

import { test, expect, type Page, type Route } from '@playwright/test';
import { fixture, pathOf } from './fixtures';

type Body = Record<string, unknown>;
type Pushed = Record<string, unknown>;

const UTM_QUERY = 'utm_source=ig&utm_medium=social&utm_content=link_in_bio';

function interceptForms(page: Page, statuses: number[] = [200]) {
	const bodies: Body[] = [];
	let call = 0;
	return page
		.route('**/api/forms', async (route) => {
			bodies.push(JSON.parse(route.request().postData() || '{}'));
			const status = statuses[Math.min(call, statuses.length - 1)];
			call += 1;
			await route.fulfill({
				status,
				contentType: 'application/json',
				body: status === 200 ? '{"ok":true}' : '{"ok":false,"error":"nope"}'
			});
		})
		.then(() => bodies);
}

function holdForms(page: Page) {
	const held: Route[] = [];
	return page.route('**/api/forms', (route) => void held.push(route)).then(() => held);
}

/** Record every control the browser's constraint validation rejects. `invalid`
 *  fires only when a submit is actually blocked, so it is positive evidence the
 *  empty submit was refused, not merely not sent yet. It does not bubble, so the
 *  listener sits on the capture phase. */
async function watchBlockedSubmits(page: Page) {
	await page.evaluate(() => {
		const w = window as Window & { __blockedBy?: string[] };
		w.__blockedBy = [];
		document.addEventListener(
			'invalid',
			(e) => w.__blockedBy!.push((e.target as HTMLInputElement).name || '?'),
			true
		);
	});
}

const blockedBy = (page: Page) =>
	page.evaluate(() => (window as Window & { __blockedBy?: string[] }).__blockedBy ?? []);

function dataLayer(page: Page): Promise<Pushed[]> {
	return page.evaluate(
		() => (window as Window & { dataLayer?: Pushed[] }).dataLayer ?? []
	) as Promise<Pushed[]>;
}

const submissionEvents = async (page: Page) =>
	(await dataLayer(page)).filter((entry) => String(entry.event ?? '').endsWith('_submitted'));

async function goto(page: Page, path: string) {
	await page.addInitScript(() => window.localStorage.setItem('cookieConsent', 'false'));
	await page.goto(path);
	await page.waitForLoadState('networkidle');
}

async function markLikeTheProbe(page: Page, formSelector: string) {
	await page.evaluate((selector) => {
		const f = document.querySelector(selector)?.closest('form') ?? document.querySelector('form');
		if (!f) throw new Error('no form to mark');
		const mark = (form: HTMLFormElement) => {
			const add = (name: string, value: string) => {
				let el = form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
				if (!el) {
					el = document.createElement('input');
					el.type = 'hidden';
					el.name = name;
					form.appendChild(el);
				}
				el.value = value;
			};
			add('testMode', 'true');
			add('cf-turnstile-response', 'testmode-1x00000000000000000000AA');
		};
		mark(f as HTMLFormElement);
		window.addEventListener(
			'submit',
			(e) => {
				if (e.target instanceof HTMLFormElement) mark(e.target);
			},
			true
		);
	}, formSelector);
}

const contactSection = (page: Page) => page.locator('section[data-slice-variation="connect"]');
const contactSubmit = (page: Page) => contactSection(page).getByRole('button', { name: 'Connect' });

async function fillContact(page: Page) {
	const s = contactSection(page);
	await s.locator('[name="name"]').fill('Ada Lovelace');
	await s.locator('[name="company"]').fill('Analytical Engines');
	await s.locator('[name="phone"]').fill('555-555-0123');
	await s.locator('[name="email"]').fill('ada@example.com');
	await s.locator('[name="message"]').fill('Looking to visit.');
}

async function pickContactDate(page: Page): Promise<string> {
	return contactSection(page)
		.locator('input[name="appointment_date"]')
		.evaluate((el) => {
			const fp = (
				el as HTMLInputElement & { _flatpickr?: { setDate: (d: Date, t: boolean) => void } }
			)._flatpickr;
			if (!fp) throw new Error('flatpickr not attached');
			const d = new Date();
			d.setDate(d.getDate() + 7);
			fp.setDate(d, true);
			const mm = String(d.getMonth() + 1).padStart(2, '0');
			const dd = String(d.getDate()).padStart(2, '0');
			return `${mm}-${dd}-${d.getFullYear()}`;
		});
}

async function pickContactTime(page: Page, label: string) {
	await contactSection(page).getByRole('button', { name: 'Preferred time of day' }).click();
	await contactSection(page).getByRole('option', { name: label }).click();
}

const artworkCard = (page: Page) =>
	page.locator('button[aria-label^="View "]:not([aria-label="View full size"])').first();

async function openInquiry(page: Page) {
	const artist = await fixture(page.request, 'artist');
	await goto(page, `${artist.path}?${UTM_QUERY}`);
	const card = artworkCard(page);
	await card.scrollIntoViewIfNeeded();
	await card.click();
	await expect(page.locator('[role="dialog"]').getByText(artist.name).first()).toBeVisible();
	await page.getByRole('button', { name: 'Inquire', exact: true }).click();
	await expect(page.locator('#lb-name')).toBeVisible();
}

async function fillInquiry(page: Page) {
	await page.locator('#lb-name').fill('Ada Lovelace');
	await page.locator('#lb-phone').fill('555-555-0123');
	await page.locator('#lb-email').fill('ada@example.com');
	await page.locator('#lb-message').fill('Is this available?');
	await page.locator('#role').selectOption('Art Advisor');
}

const inquirySubmit = (page: Page) =>
	page
		.locator('[role="dialog"]')
		.locator('button')
		.filter({ hasText: /^\s*Submit/ });

async function openNewsletter(page: Page) {
	await goto(page, `/?${UTM_QUERY}`);
	await page.locator('footer').scrollIntoViewIfNeeded();
	await page.locator('footer').getByText('Subscribe to our newsletter').click();
	await expect(page.locator('#newsletter-email')).toBeVisible();
}

const newsletterSubmit = (page: Page) =>
	page
		.locator('button')
		.filter({ hasText: 'Subscribe' })
		.filter({ hasNotText: /newsletter/i });

async function fillRsvp(page: Page) {
	await page.locator('#rsvp-name').fill('Ada Lovelace');
	await page.locator('#rsvp-email').fill('ada@example.com');
	await page.locator('#rsvp-guests').fill('3');
}

const rsvpSubmit = (page: Page) => page.getByRole('button', { name: 'Submit RSVP' });

test.describe('contact form', () => {
	test('the payload is unchanged, field by field', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await goto(page, `/contact?${UTM_QUERY}`);
		await fillContact(page);
		await pickContactTime(page, 'Afternoon');

		await contactSubmit(page).click();
		await expect(page.getByText('Thank you for reaching out!')).toBeVisible();

		expect(bodies).toHaveLength(1);
		expect(bodies[0]).toEqual({
			name: 'Ada Lovelace',
			company: 'Analytical Engines',
			phone: '555-555-0123',
			email: 'ada@example.com',
			'bot-field': '',
			appointment_date: '',
			appointment_time: 'Afternoon',
			message: 'Looking to visit.',
			formType: 'contact',
			sourceUrl: page.url(),
			utm: UTM_QUERY
		});
	});

	test('a chosen appointment date reaches the payload', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await goto(page, '/contact');
		await fillContact(page);
		const date = await pickContactDate(page);

		await contactSubmit(page).click();
		await expect.poll(() => bodies.length).toBe(1);
		expect(bodies[0].appointment_date).toBe(date);
	});

	test('required fields block an empty submit', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await goto(page, '/contact');
		await watchBlockedSubmits(page);

		await contactSubmit(page).click();
		await expect.poll(async () => (await blockedBy(page)).length).toBeGreaterThan(0);

		expect(bodies).toHaveLength(0);
		await expect(page.getByText('Thank you for reaching out!')).toHaveCount(0);
		expect(await submissionEvents(page)).toHaveLength(0);
	});

	test(
		'the page’s first form is the contact form, as the form-e2e probe assumes',
		{ tag: '@smoke' },
		async ({ page }) => {
			await goto(page, '/contact');
			const first = await page.evaluate(() => {
				const f = document.querySelector('form');
				return f ? !!f.closest('section[data-slice-variation="connect"]') : null;
			});
			expect(first).toBe(true);
		}
	);

	test(
		'the probe’s testMode marker is forwarded and the success banner is a status',
		{ tag: '@smoke' },
		async ({ page }) => {
			const bodies = await interceptForms(page);
			await goto(page, '/contact');
			await fillContact(page);
			await markLikeTheProbe(page, 'form');

			await page.locator('button[type="submit"], input[type="submit"]').first().click();
			await expect(page.locator('[role="status"]').first()).toBeVisible();

			expect(bodies).toHaveLength(1);
			expect(bodies[0].testMode).toBe(true);
			expect(bodies[0].formType).toBe('contact');
		}
	);

	test(
		'GA4 hears nothing until the ingest answers, and then only on a 2xx',
		{ tag: '@smoke' },
		async ({ page }) => {
			const held = await holdForms(page);
			await goto(page, '/contact');
			await fillContact(page);

			await contactSubmit(page).click();
			// The request is parked, so submitForm is suspended on its fetch: a push
			// made on the click (before the fetch) is already on the dataLayer.
			await expect.poll(() => held.length).toBe(1);
			expect(await submissionEvents(page)).toHaveLength(0);

			await held[0].fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
			await expect.poll(async () => (await submissionEvents(page)).length).toBe(1);
			const [pushed] = await submissionEvents(page);
			expect(pushed).toEqual({ event: 'contact_submitted', form_type: 'contact' });
		}
	);

	test(
		'a failed contact submission announces nothing and says so',
		{ tag: '@smoke' },
		async ({ page }) => {
			await interceptForms(page, [502]);
			await goto(page, '/contact');
			await fillContact(page);

			await contactSubmit(page).click();
			// The alert renders only after submitForm returns, and submitForm decides
			// the push before returning, so a stray push would already be here.
			await expect(page.getByRole('alert')).toBeVisible();
			expect(await submissionEvents(page)).toHaveLength(0);
		}
	);
});

test.describe('inquiry form', () => {
	test('the payload is unchanged, field by field', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await openInquiry(page);
		await fillInquiry(page);

		await inquirySubmit(page).click();
		await expect(page.getByText('Thank you for reaching out!')).toBeVisible();

		expect(bodies).toHaveLength(1);
		const { piece, artist } = bodies[0] as { piece: string; artist: string };
		expect(piece).toMatch(/^.+, .*\d{4}/);
		expect(artist).toBe((await fixture(page.request, 'artist')).name);
		expect(bodies[0]).toEqual({
			name: 'Ada Lovelace',
			phone: '555-555-0123',
			email: 'ada@example.com',
			'bot-field': '',
			message: 'Is this available?',
			piece,
			artist,
			role: 'Art Advisor',
			formType: 'inquiry',
			sourceUrl: page.url(),
			utm: UTM_QUERY
		});
	});

	test('required fields block an empty submit', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await openInquiry(page);
		await watchBlockedSubmits(page);

		await inquirySubmit(page).click();
		await expect.poll(async () => (await blockedBy(page)).length).toBeGreaterThan(0);

		expect(bodies).toHaveLength(0);
		await expect(page.getByText('Thank you for reaching out!')).toHaveCount(0);
	});

	test('the testMode marker is forwarded', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await openInquiry(page);
		await fillInquiry(page);
		await markLikeTheProbe(page, '#lb-email');

		await inquirySubmit(page).click();
		await expect(page.locator('[role="status"]').first()).toBeVisible();
		expect(bodies[0].testMode).toBe(true);
		expect(bodies[0].formType).toBe('inquiry');
	});

	test(
		'GA4 waits for a 2xx and carries only the allow-listed fields',
		{ tag: '@smoke' },
		async ({ page }) => {
			const held = await holdForms(page);
			await openInquiry(page);
			await fillInquiry(page);

			await inquirySubmit(page).click();
			// The request is parked, so submitForm is suspended on its fetch: a push
			// made on the click (before the fetch) is already on the dataLayer.
			await expect.poll(() => held.length).toBe(1);
			expect(await submissionEvents(page)).toHaveLength(0);

			const sent = JSON.parse(held[0].request().postData() || '{}') as Body;
			await held[0].fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
			await expect.poll(async () => (await submissionEvents(page)).length).toBe(1);
			const [pushed] = await submissionEvents(page);
			expect(pushed).toEqual({
				event: 'inquiry_submitted',
				form_type: 'inquiry',
				piece: sent.piece,
				artist: sent.artist,
				role: 'Art Advisor',
				utm_source: 'ig',
				utm_medium: 'social',
				utm_content: 'link_in_bio'
			});
		}
	);

	test('a failed inquiry announces nothing', { tag: '@smoke' }, async ({ page }) => {
		await interceptForms(page, [500]);
		await openInquiry(page);
		await fillInquiry(page);

		await inquirySubmit(page).click();
		// The alert renders only after submitForm returns, and submitForm decides
		// the push before returning, so a stray push would already be here.
		await expect(page.getByRole('alert')).toBeVisible();
		expect(await submissionEvents(page)).toHaveLength(0);
	});
});

test.describe('newsletter form', () => {
	test('the payload is unchanged, field by field', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await openNewsletter(page);
		await page.locator('#newsletter-email').fill('  reader@example.com ');

		await newsletterSubmit(page).click();
		await expect(page.getByText('Thank you for joining')).toBeVisible();

		expect(bodies).toHaveLength(1);
		expect(bodies[0]).toEqual({
			'bot-field': '',
			email: 'reader@example.com',
			formType: 'newsletter',
			sourceUrl: page.url(),
			utm: UTM_QUERY
		});
	});

	test(
		'the empty-email message still shows, and nothing is sent',
		{ tag: '@smoke' },
		async ({ page }) => {
			const bodies = await interceptForms(page);
			await openNewsletter(page);

			await newsletterSubmit(page).click();
			await expect(page.getByText('Please enter your email address.')).toBeVisible();
			expect(bodies).toHaveLength(0);
		}
	);

	test('the testMode marker is forwarded', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await openNewsletter(page);
		await page.locator('#newsletter-email').fill('reader@example.com');
		await markLikeTheProbe(page, '#newsletter-email');

		await newsletterSubmit(page).click();
		await expect(page.locator('[role="status"]').first()).toBeVisible();
		expect(bodies[0].testMode).toBe(true);
		expect(bodies[0].formType).toBe('newsletter');
	});

	test('GA4 hears nothing until the ingest answers 2xx', { tag: '@smoke' }, async ({ page }) => {
		const held = await holdForms(page);
		await openNewsletter(page);
		await page.locator('#newsletter-email').fill('reader@example.com');

		await newsletterSubmit(page).click();
		// The request is parked, so submitForm is suspended on its fetch: a push
		// made on the click (before the fetch) is already on the dataLayer.
		await expect.poll(() => held.length).toBe(1);
		expect(await submissionEvents(page)).toHaveLength(0);

		await held[0].fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
		await expect.poll(async () => (await submissionEvents(page)).length).toBe(1);
	});
});

test.describe('rsvp form', () => {
	test('the payload is unchanged, field by field', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		const rsvp = await fixture(page.request, 'rsvp');
		await goto(page, `${rsvp.path}?${UTM_QUERY}`);
		const eventName = (await page.locator('section h2').first().textContent())?.trim();
		await fillRsvp(page);

		await rsvpSubmit(page).click();
		await expect(page.getByText('Thank you for your RSVP!')).toBeVisible();

		expect(bodies).toHaveLength(1);
		expect(bodies[0]).toEqual({
			'bot-field': '',
			name: 'Ada Lovelace',
			email: 'ada@example.com',
			event: eventName,
			event_uid: rsvp.uid,
			guests: '3',
			formType: 'rsvp',
			sourceUrl: page.url(),
			utm: UTM_QUERY
		});
	});

	test('required fields block an empty submit', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await goto(page, (await fixture(page.request, 'rsvp')).path);
		await watchBlockedSubmits(page);

		await rsvpSubmit(page).click();
		await expect.poll(async () => (await blockedBy(page)).length).toBeGreaterThan(0);

		expect(bodies).toHaveLength(0);
		await expect(page.getByText('Thank you for your RSVP!')).toHaveCount(0);
		expect(await submissionEvents(page)).toHaveLength(0);
	});

	test('the testMode marker is forwarded', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await goto(page, (await fixture(page.request, 'rsvp')).path);
		await fillRsvp(page);
		await markLikeTheProbe(page, '#rsvp-email');

		await rsvpSubmit(page).click();
		await expect(page.locator('[role="status"]').first()).toBeVisible();
		expect(bodies[0].testMode).toBe(true);
		expect(bodies[0].formType).toBe('rsvp');
	});

	test('GA4 hears nothing until the ingest answers 2xx', { tag: '@smoke' }, async ({ page }) => {
		const held = await holdForms(page);
		const rsvp = await fixture(page.request, 'rsvp');
		await goto(page, rsvp.path);
		await fillRsvp(page);

		await rsvpSubmit(page).click();
		// The request is parked, so submitForm is suspended on its fetch: a push
		// made on the click (before the fetch) is already on the dataLayer.
		await expect.poll(() => held.length).toBe(1);
		expect(await submissionEvents(page)).toHaveLength(0);

		await held[0].fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
		await expect.poll(async () => (await submissionEvents(page)).length).toBe(1);
		const [pushed] = await submissionEvents(page);
		expect(pushed.event).toBe('rsvp_submitted');
		expect(pushed.exhibition_uid).toBe(rsvp.uid);
	});
});

test(
	'/health declares testMode forwarding for the form-e2e probe',
	{ tag: '@smoke' },
	async ({ request }) => {
		const res = await request.get('/health');
		expect(res.ok()).toBe(true);
		const body = await res.json();
		expect(body.forms.testMode).toBe(true);
	}
);

test.describe('inside a real <form>', () => {
	test('the form buttons keep the site’s button type, not the old stub-form rule', async ({
		page
	}) => {
		await goto(page, '/contact');
		const connect = await contactSubmit(page).evaluate((el) => {
			const s = getComputedStyle(el);
			return { font: s.fontFamily, size: s.fontSize, overflow: s.overflow };
		});
		expect(connect.font).toContain('commuters-sans');
		expect(connect.size).toBe('12px');
		expect(connect.overflow).toBe('visible');

		await page.goto((await fixture(page.request, 'rsvp')).path);
		const rsvp = await rsvpSubmit(page).evaluate((el) => getComputedStyle(el).fontFamily);
		expect(rsvp).toContain('commuters-sans');
	});

	test('the newsletter Subscribe arrow is not clipped', async ({ page }) => {
		await openNewsletter(page);
		const overflow = await newsletterSubmit(page).evaluate((el) => getComputedStyle(el).overflow);
		expect(overflow).toBe('visible');
	});

	for (const { name, path, fill, submit } of [
		{ name: 'contact', path: '/contact', fill: fillContact, submit: contactSubmit },
		{ name: 'rsvp', path: 'rsvp', fill: fillRsvp, submit: rsvpSubmit }
	]) {
		test(
			`a ${name} submit before hydration never puts the visitor’s details in the URL`,
			{ tag: '@smoke' },
			async ({ browser }) => {
				const context = await browser.newContext({ javaScriptEnabled: false });
				const page = await context.newPage();
				await page.goto(await pathOf(page.request, path));
				await fill(page);
				await submit(page)
					.click({ force: true, timeout: 2000 })
					.catch(() => {});
				// press() waits for any navigation it starts (a GET submit), and
				// load waits for that navigation to commit its URL.
				await page.locator('[name="email"]').first().press('Enter');
				await page.waitForLoadState('load');
				expect(page.url()).not.toContain('ada%40example.com');
				expect(page.url()).not.toContain('ada@example.com');
				expect(new URL(page.url()).search).toBe('');
				await context.close();
			}
		);
	}
});

// UTMs belong to the visit, not the page (2026-11-09): a campaign link lands
// the visitor on one page, and the form they finally send is often on another,
// reached by a full page load (a reload, a new tab, a link outside the router).
// The landing tags must still reach that form's payload.
test.describe('UTMs from the landing page', () => {
	const LANDING = 'utm_source=test&utm_campaign=x';

	test(
		'land tagged, load an artist page untagged, and the inquiry carries the landing UTMs',
		{ tag: '@smoke' },
		async ({ page }) => {
			const bodies = await interceptForms(page);
			await goto(page, `/?${LANDING}`);
			await goto(page, (await fixture(page.request, 'artist')).path);
			expect(page.url()).not.toContain('utm_');
			const card = artworkCard(page);
			await card.scrollIntoViewIfNeeded();
			await card.click();
			await page.getByRole('button', { name: 'Inquire', exact: true }).click();
			await fillInquiry(page);
			await inquirySubmit(page).click();

			await expect.poll(() => bodies.length).toBe(1);
			expect(bodies[0]).toMatchObject({ formType: 'inquiry', utm: LANDING });
		}
	);

	test(
		'land tagged, load the contact page untagged, and the appointment carries them',
		{ tag: '@smoke' },
		async ({ page }) => {
			const bodies = await interceptForms(page);
			await goto(page, `/?${LANDING}`);
			await goto(page, '/contact');
			await fillContact(page);
			await pickContactTime(page, 'Afternoon');
			await contactSubmit(page).click();
			await expect(page.getByText('Thank you for reaching out!')).toBeVisible();

			expect(bodies).toHaveLength(1);
			expect(bodies[0]).toMatchObject({ formType: 'contact', utm: LANDING });
		}
	);

	test('an untagged visit still sends no utm key', { tag: '@smoke' }, async ({ page }) => {
		const bodies = await interceptForms(page);
		await goto(page, '/contact');
		await fillContact(page);
		await pickContactTime(page, 'Afternoon');
		await contactSubmit(page).click();
		await expect(page.getByText('Thank you for reaching out!')).toBeVisible();

		expect(bodies).toHaveLength(1);
		expect(bodies[0]).not.toHaveProperty('utm');
	});
});
