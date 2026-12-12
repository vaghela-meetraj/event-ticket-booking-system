import { expect, test } from '@playwright/test';
import { loginAs, trackPageErrors } from './helpers';

test.describe('Admin Events Management E2E', () => {
  test('creates custom-category event, adds seats, edits totalCapacity, toggles past events, and deletes', async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    const uniqueTag = Date.now().toString().slice(-6);
    const eventCode = `EVT-ADM-${uniqueTag}`;

    await loginAs(page, 'admin@eventbook.local', 'AdminPass123!');
    await expect(page.getByRole('link', { name: /admin panel/i })).toBeVisible();
    await page.getByRole('link', { name: /admin panel/i }).click();
    await expect(page.getByRole('heading', { name: /manage events/i })).toBeVisible();

    // Create event with custom category and 0 seats
    await page.getByRole('button', { name: /create event/i }).click();
    const createDialog = page.getByRole('dialog');
    await createDialog.getByLabel(/event code/i).fill(eventCode);
    await createDialog.getByLabel(/event name/i).fill('Ceramic Craft Studio');
    await createDialog.getByLabel(/venue/i).fill('Harbor Studio');
    await createDialog.getByLabel(/^category$/i).selectOption('__custom__');
    await createDialog.getByLabel(/custom category/i).fill('workshop');
    await createDialog.getByLabel(/ticket price \(₹\)/i).fill('35');
    await createDialog.getByLabel(/seats available/i).fill('0');

    await createDialog.getByRole('button', { name: /save event/i }).click();
    await expect(createDialog).not.toBeVisible();

    const createdRow = page.locator('div[data-testid^="admin-event-row-"]', {
      hasText: 'Ceramic Craft Studio',
    });
    await expect(createdRow).toBeVisible();
    await expect(createdRow).toContainText(/workshop/i);

    // Add +25 seats
    await createdRow.getByRole('button', { name: /add seats/i }).click();
    const seatsDialog = page.getByRole('dialog');
    await seatsDialog.getByRole('button', { name: '+25' }).click();
    await seatsDialog.getByRole('button', { name: /confirm add seats/i }).click();
    await expect(seatsDialog).not.toBeVisible();
    await expect(createdRow).toContainText('25');

    // Edit event via totalCapacity
    await createdRow.getByRole('button', { name: /edit/i }).click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByLabel(/event name/i).fill('Ceramic Craft Deluxe');
    await editDialog.getByLabel(/total capacity/i).fill('40');
    await editDialog.getByRole('button', { name: /save changes/i }).click();
    await expect(editDialog).not.toBeVisible();

    const editedRow = page.locator('div[data-testid^="admin-event-row-"]', {
      hasText: 'Ceramic Craft Deluxe',
    });
    await expect(editedRow).toContainText('40');

    // Toggle Show past events cleanly
    const pastToggle = page.getByLabel(/show past events/i);
    await pastToggle.check();
    await expect(pastToggle).toBeChecked();
    await pastToggle.uncheck();

    // Delete created test event cleanly
    await editedRow.getByRole('button', { name: /^delete$/i }).click();
    await editedRow.getByRole('button', { name: /confirm delete/i }).click();
    await expect(page.getByRole('heading', { name: 'Ceramic Craft Deluxe' })).not.toBeVisible();

    expect(errors).toEqual([]);
  });
});
