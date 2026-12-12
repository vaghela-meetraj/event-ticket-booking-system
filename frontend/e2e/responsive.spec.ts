import { expect, test, type Locator, type Page } from '@playwright/test';

const viewports = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];

for (const viewport of viewports) {
  test(`landing and sign-in dialog fit at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/the good stuff\s*happens live/i);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      viewport.width,
    );

    await page.getByRole('link', { name: 'Book a ticket' }).click();
    const dialog = page.getByRole('dialog', { name: 'Welcome back' });
    await expect(dialog).toBeVisible();

    const bounds = await dialog.boundingBox();
    if (!bounds) throw new Error('Sign-in dialog has no visible bounds');
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
  });
}

test('the landing hero fits a short desktop window without page scrolling', async ({ page }) => {
  const viewport = { width: 1470, height: 725 };
  await page.setViewportSize(viewport);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('img', { name: /singer performing/i })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  expect(dimensions.width).toBeLessThanOrEqual(viewport.width);
  expect(dimensions.height).toBeLessThanOrEqual(viewport.height);
});

async function openAsAttendee(page: Page, path: string) {
  await page.addInitScript(() => localStorage.setItem('etbs_auth_token', 'test-token'));
  await page.route('**/api/auth/me', (route) => route.fulfill({
    json: { user: { id: 'user-1', name: 'Attendee', email: 'attendee@e2e.local', role: 'USER' } },
  }));
  const dateTime = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const events = Array.from({ length: 12 }, (_, index) => ({
    id: `event-${index}`,
    eventCode: `EVT-${index}`,
    name: `Upcoming concert ${index + 1}`,
    category: 'concert',
    venue: 'Grand Arena',
    dateTime,
    ticketPrice: 500,
    seatsAvailable: 10,
  }));
  await page.route('**/api/events', (route) => route.fulfill({ json: { events } }));
  await page.route('**/api/bookings/me', (route) => route.fulfill({ json: { bookings: [] } }));
  await page.goto(path);
}

async function expectUnderlineCentered(underline: Locator, link: Locator) {
  await expect(link).toHaveAttribute('aria-current', 'page');
  await expect(underline).toBeVisible();
  await expect.poll(async () => {
    const [line, label] = await Promise.all([underline.boundingBox(), link.boundingBox()]);
    return line && label && line.width > 0 && line.width < label.width
      && Math.abs(line.x + line.width / 2 - (label.x + label.width / 2)) < 1
      && Math.abs(line.y + line.height - (label.y + label.height)) <= 2;
  }).toBe(true);
}

test('the navigation underline slides between pages and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openAsAttendee(page, '/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const underline = nav.locator('.site-nav-indicator');
  const home = nav.getByRole('link', { name: 'Home' });
  const events = nav.getByRole('link', { name: 'Events' });
  const bookings = nav.getByRole('link', { name: 'My Bookings' });
  await page.evaluate(() => document.fonts.ready);
  await expectUnderlineCentered(underline, home);

  // Count actual position transitions on this element, including across route changes.
  await underline.evaluate((element) => {
    element.setAttribute('data-test-slides', '0');
    element.addEventListener('transitionrun', (event) => {
      if ((event as TransitionEvent).propertyName === 'left') {
        const count = Number(element.getAttribute('data-test-slides'));
        element.setAttribute('data-test-slides', String(count + 1));
      }
    });
  });

  await events.click();
  await expectUnderlineCentered(underline, events);
  await expect(underline).toHaveAttribute('data-test-slides', '1');

  await bookings.click();
  await expectUnderlineCentered(underline, bookings);
  await expect(underline).toHaveAttribute('data-test-slides', '2');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goBack();
  await expectUnderlineCentered(underline, events);
  await expect(underline).toHaveCSS('transition-duration', '0s');
  await expect(underline).toHaveAttribute('data-test-slides', '2');
});

for (const width of [390, 1280]) {
  test(`the navbar stays pinned while scrolling at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await openAsAttendee(page, '/events');
    await expect(page.getByRole('heading', { name: 'Upcoming concert 12' })).toBeVisible();

    await page.evaluate(() => window.scrollTo(0, 600));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    const header = page.getByRole('banner');
    expect((await header.boundingBox())?.y).toBe(0);

    if (width === 390) {
      await header.getByRole('button', { name: 'Open navigation' }).click();
      const nav = header.getByRole('navigation', { name: 'Main navigation' });
      await expectUnderlineCentered(nav.locator('.site-nav-indicator'), nav.getByRole('link', { name: 'Events' }));
    }
    await header.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/the good stuff\s*happens live/i);
  });
}
