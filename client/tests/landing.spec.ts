import { expect, test } from '@playwright/test';

test('renders the public landing page and primary navigation', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle('Darasa360°');
  await expect(page.getByRole('heading', { name: /Your whole school/i })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in' }).first()).toHaveAttribute(
    'href',
    '/login'
  );
  await expect(page.getByRole('link', { name: /Get started for your school/i })).toHaveAttribute(
    'href',
    '/onboard'
  );
});

test('opens the sign-in form from the landing page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Sign in' }).first().click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
});
