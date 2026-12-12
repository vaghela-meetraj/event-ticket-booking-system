import { expect, test } from '@playwright/test';
import { loginAs, registerUser, trackPageErrors } from './helpers';

test.describe('Auth & Routing E2E', () => {
  test('landing page navigation, user registration, login, logout, and RBAC guard', async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    const uniqueTag = Date.now().toString().slice(-6);
    const userEmail = `alice.auth.${uniqueTag}@e2e.local`;

    // Opening sign-in keeps the landing page behind the dialog.
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const bookLink = page.getByRole('link', { name: 'Book a ticket' });
    await expect(bookLink).toBeVisible();
    await bookLink.click();
    await expect(page.getByRole('dialog', { name: 'Welcome back' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(bookLink).toBeFocused();

    // Register redirects to authenticated Upcoming Events dashboard
    await registerUser(page, {
      name: 'Alice Auth',
      email: userEmail,
      password: 'StrongPass123!',
    });
    await expect(page).toHaveURL(/\/events$/);

    // Standard USER cannot access /admin
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /upcoming events/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /admin panel/i })).not.toBeVisible();

    // Logout returns to Landing Page, then Sign In works
    await page.getByRole('button', { name: /log\s*out/i }).click();
    await expect(bookLink).toBeVisible();

    await loginAs(page, userEmail, 'StrongPass123!');
    await expect(page.getByRole('heading', { name: /upcoming events/i })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
