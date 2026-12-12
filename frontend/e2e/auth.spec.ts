import { expect, test } from '@playwright/test';
import { loginAs, registerUser, trackPageErrors } from './helpers';

test.describe('Auth & Routing E2E', () => {
  test('landing page navigation, user registration, login, logout, and RBAC guard', async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    const uniqueTag = Date.now().toString().slice(-6);
    const userEmail = `alice.auth.${uniqueTag}@e2e.local`;

    // Unauthenticated / renders public Landing Page with CTAs
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: /^sign in$/i })).toHaveAttribute('href', '/login');
    await expect(page.getByRole('link', { name: /^create account$/i })).toHaveAttribute(
      'href',
      '/register',
    );

    // Register redirects to authenticated Upcoming Events dashboard
    await registerUser(page, {
      name: 'Alice Auth',
      email: userEmail,
      password: 'StrongPass123!',
    });

    // Standard USER cannot access /admin
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /upcoming events/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /admin panel/i })).not.toBeVisible();

    // Logout returns to Landing Page, then Sign In works
    await page.getByRole('button', { name: /logout/i }).click();
    await expect(page.getByRole('link', { name: /^sign in$/i })).toBeVisible();

    await loginAs(page, userEmail, 'StrongPass123!');
    await expect(page.getByRole('heading', { name: /upcoming events/i })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
