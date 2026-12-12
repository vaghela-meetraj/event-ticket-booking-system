import { expect, type Page } from '@playwright/test';

export const API_URL = process.env.PLAYWRIGHT_API_URL ?? 'http://localhost:3000';

export function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('/api/events')) {
      errors.push(`HTTP ${res.status()} ${res.url()}`);
    }
  });
  return errors;
}

export async function registerUser(
  page: Page,
  { name, email, password }: { name: string; email: string; password: string },
) {
  await page.goto('/register');
  await expect(page.getByRole('heading', { name: /create your account/i })).toBeVisible();
  await page.getByLabel(/full name/i).fill(name);
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page.getByRole('heading', { name: /upcoming events/i })).toBeVisible();
}

export async function loginAs(page: Page, email: string, password: string) {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();
  await page.getByLabel(/^email$/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
}
