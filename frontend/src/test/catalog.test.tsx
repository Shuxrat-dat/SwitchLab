import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { vi } from 'vitest'
import { CatalogPage } from '../store-pages'
import type { ProductSummaryDto } from '../types'

const product: ProductSummaryDto = {
  id: 'product-1',
  slug: 'relay-65',
  name: 'Relay 65',
  description: 'A compact daily driver.',
  price_cents: 18900,
  featured: true,
  image_url: 'local://switchyard-artwork',
  category: { id: 'category-1', slug: 'keyboards', name: 'Keyboards' },
  total_stock: 5,
  created_at: '2026-01-01T00:00:00Z',
}

function json(data: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

function renderCatalog() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/catalog']}>
        <Routes>
          <Route path="/catalog" element={<CatalogPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('catalog filters', () => {
  it('synchronizes search, category, and sort filters with product requests', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/api/categories')) {
        return json([
          { id: 1, slug: 'keyboards', name: 'Keyboards' },
          { id: 2, slug: 'switches', name: 'Switches' },
        ])
      }
      return json({ items: [product], total: 1, limit: 9, offset: 0 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderCatalog()

    expect(await screen.findByRole('heading', { name: 'Relay 65' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /F3 Switches/i }))
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes('category=switches')),
      ).toBe(true)
    })

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort products' }), 'price_asc')
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes('sort=price_asc')),
      ).toBe(true)
    })

    await user.type(
      screen.getByRole('searchbox', { name: /Search the catalog/ }),
      'quiet',
    )
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes('search=quiet')),
      ).toBe(true)
    })
  })
})
