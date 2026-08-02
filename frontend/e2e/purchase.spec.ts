import { expect, test } from '@playwright/test'

test('seeded customer can configure and purchase a keyboard', async ({ page }) => {
  const email = process.env.E2E_EMAIL ?? 'demo@switchyard.dev'
  const password = process.env.E2E_PASSWORD ?? 'demo12345'

  await page.goto('/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/account/)

  await page.goto('/catalog?category=keyboards')
  await page.locator('.product-card__foot a').first().click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  const availableVariant = page.locator('.variant-picker label').filter({ hasNotText: 'Out of stock' }).first()
  await availableVariant.click()
  await page.getByRole('button', { name: /Add to cart/ }).click()
  await page.getByRole('link', { name: /Secure checkout/ }).click()

  await page.getByLabel('Recipient name').fill('Demo Developer')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Street address').fill('404 Source Street')
  await page.getByLabel('City').fill('Portland')
  await page.getByLabel('State / region').fill('OR')
  await page.getByLabel('Postal code').fill('97205')
  await page.getByLabel('Country').fill('United States')
  await page.getByRole('button', { name: /Place order/ }).click()

  await expect(page).toHaveURL(/\/order-success\//)
  await expect(page.getByRole('heading', { name: 'Your build is in motion.' })).toBeVisible()
  await expect(page.getByText('ORDER ACCEPTED')).toBeVisible()
})
