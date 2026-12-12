import { expect, test } from '@playwright/test';
import { API_URL, registerUser, trackPageErrors } from './helpers';

test.describe('Booking & Search E2E', () => {
  test('searches upcoming events, books tickets in ₹ INR, views My Bookings, and cancels', async ({
    page,
    request,
  }) => {
    const errors = trackPageErrors(page);
    const uniqueTag = Date.now().toString().slice(-6);
    const userEmail = `alice.book.${uniqueTag}@e2e.local`;

    // Provision isolated events via Admin API so E2E never breaks on shared dev DB mutations
    const loginRes = await request.post(`${API_URL}/api/auth/login`, {
      data: { email: 'admin@eventbook.local', password: 'AdminPass123!' },
    });
    expect(loginRes.ok()).toBe(true);
    const { token: adminToken } = (await loginRes.json()) as { token: string };

    const headers = { Authorization: `Bearer ${adminToken}` };
    const bookableName = `E2E Concert ${uniqueTag}`;
    const soldOutName = `E2E SoldOut ${uniqueTag}`;
    const otherName = `E2E Conf ${uniqueTag}`;
    const createdIds: string[] = [];

    const createEvent = async (payload: Record<string, unknown>) => {
      const res = await request.post(`${API_URL}/api/events`, { headers, data: payload });
      expect(res.ok()).toBe(true);
      const { event } = (await res.json()) as { event: { id: string } };
      createdIds.push(event.id);
      return event.id;
    };

    try {
      await createEvent({
        eventCode: `E2E-BK-${uniqueTag}`,
        name: bookableName,
        venue: 'Grand Arena',
        category: 'concert',
        dateTime: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        ticketPrice: 59.99,
        seatsAvailable: 10,
      });
      await createEvent({
        eventCode: `E2E-SO-${uniqueTag}`,
        name: soldOutName,
        venue: 'Opera Hall',
        category: 'theatre',
        dateTime: new Date(Date.now() + 8 * 86_400_000).toISOString(),
        ticketPrice: 45,
        seatsAvailable: 0,
      });
      await createEvent({
        eventCode: `E2E-CF-${uniqueTag}`,
        name: otherName,
        venue: 'Tech Center',
        category: 'conference',
        dateTime: new Date(Date.now() + 9 * 86_400_000).toISOString(),
        ticketPrice: 120,
        seatsAvailable: 20,
      });

      await registerUser(page, {
        name: 'Alice Booker',
        email: userEmail,
        password: 'StrongPass123!',
      });

      // Dashboard shows upcoming events & disables Sold Out events
      await expect(page.getByText(bookableName)).toBeVisible();
      const soldOutCard = page.locator('article', { hasText: soldOutName });
      await expect(soldOutCard.getByRole('button', { name: /sold out/i })).toBeDisabled();

      // Search & Reset
      await page.getByLabel(/category/i).selectOption('concert');
      await page.getByRole('button', { name: /^search$/i }).click();
      await expect(page.getByText(bookableName)).toBeVisible();
      await expect(page.getByText(otherName)).not.toBeVisible();

      await page.getByRole('button', { name: /reset/i }).click();
      await expect(page.getByText(otherName)).toBeVisible();

      // Book 2 tickets with ₹ live total
      const concertCard = page.locator('article', { hasText: bookableName });
      await concertCard.getByRole('button', { name: /book tickets/i }).click();

      const bookDialog = page.getByRole('dialog');
      await bookDialog.getByLabel(/number of tickets/i).fill('2');
      await expect(bookDialog.getByText('₹119.98')).toBeVisible();

      await bookDialog.getByRole('button', { name: /confirm booking/i }).click();
      await expect(bookDialog).not.toBeVisible();
      await expect(page.getByRole('status')).toContainText(/booked 2 tickets/i);
      await expect(concertCard).toContainText('8 seats left');

      // My Bookings + Cancel Booking restores seats
      await page.getByRole('link', { name: 'My Bookings', exact: true }).click();
      await expect(page.getByRole('heading', { name: /my bookings/i })).toBeVisible();
      await expect(page.getByText(bookableName)).toBeVisible();
      await expect(page.getByText('₹119.98')).toBeVisible();

      await page.getByRole('button', { name: /cancel booking/i }).click();
      await expect(page.getByText('cancelled')).toBeVisible();
      await expect(page.getByRole('button', { name: /cancel booking/i })).not.toBeVisible();

      expect(errors).toEqual([]);
    } finally {
      // Remove non-booked test events (concert had a booking history record, delete others cleanly)
      for (const id of createdIds) {
        await request.delete(`${API_URL}/api/events/${id}`, { headers }).catch(() => {});
      }
    }
  });
});
