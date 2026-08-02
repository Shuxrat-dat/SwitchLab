import { expect, test } from '@playwright/test'

test('seeded administrator can inspect the control bay', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email address').fill('admin@switchyard.dev')
  await page.getByLabel('Password').fill('admin12345')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/account/)

  await page.goto('/admin')
  await expect(
    page.getByRole('heading', { name: 'Workshop overview' }),
  ).toBeVisible()
  await expect(page.getByText('API CONNECTED')).toBeVisible()

  await page.goto('/admin/products')
  await expect(
    page.getByRole('heading', { name: 'Products & inventory' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add product' })).toBeVisible()

  await page.goto('/admin/orders')
  await expect(page.getByRole('heading', { name: 'Order queue' })).toBeVisible()
})
