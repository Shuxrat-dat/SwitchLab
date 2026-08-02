import {
  normalizeOrderDetail,
  normalizeProductDetail,
  normalizeProductSummary,
  toBackendProductInput,
  toCheckoutDto,
} from '../api'
import type { OrderDto, ProductDetailDto, ProductSummaryDto } from '../types'

const summary: ProductSummaryDto = {
  id: 'product-1',
  name: 'Relay 65',
  slug: 'relay-65',
  description: 'A compact daily driver. Built for deep focus.',
  price_cents: 18900,
  featured: true,
  image_url: 'local://switchyard-artwork',
  category: { id: 'category-1', name: 'Keyboards', slug: 'keyboards' },
  total_stock: 14,
  created_at: '2026-01-01T00:00:00Z',
}

const detail: ProductDetailDto = {
  ...summary,
  gallery: [],
  specs: {
    subtitle: 'Compact, deliberate, ready to ship.',
    accent_color: '#FF5C4D',
    mounting: 'Gasket',
  },
  variants: [
    {
      id: 'variant-1',
      name: 'Graphite linear',
      sku: 'REL-65-LIN',
      price_cents: 19900,
      stock: 8,
      attributes: {
        layout: 'ANSI 65%',
        switch_type: 'Linear',
        color: 'Graphite',
      },
    },
  ],
  updated_at: '2026-01-02T00:00:00Z',
}

describe('API DTO normalization', () => {
  it('creates display-only summary variants without exposing a checkout ID', () => {
    const product = normalizeProductSummary(summary)

    expect(product.subtitle).toBe('A compact daily driver.')
    expect(product.variants[0]).toMatchObject({
      id: 'summary:product-1',
      price_cents: 18900,
      stock: 14,
      synthetic: true,
    })
    expect(() =>
      toCheckoutDto({
        items: [{ variant_id: product.variants[0].id, quantity: 1 }],
        shipping_name: 'Demo Developer',
        shipping_email: 'demo@switchyard.dev',
        shipping_address1: '404 Source Street',
        shipping_city: 'Portland',
        shipping_postal_code: '97205',
        shipping_country: 'United States',
      }),
    ).toThrow('Choose a real product configuration')
  })

  it('extracts internal presentation specs and normalizes variant attributes', () => {
    const product = normalizeProductDetail(detail)

    expect(product.subtitle).toBe('Compact, deliberate, ready to ship.')
    expect(product.accent_color).toBe('#FF5C4D')
    expect(product.specs).toEqual({ mounting: 'Gasket' })
    expect(product.variants[0]).toMatchObject({
      layout: 'ANSI 65%',
      switch_type: 'Linear',
      color: 'Graphite',
    })
  })

  it('round-trips presentation fields through backend specs and attributes', () => {
    const product = normalizeProductDetail(detail)
    const payload = toBackendProductInput({
      category_id: product.category.id,
      name: product.name,
      slug: product.slug,
      description: product.description,
      subtitle: product.subtitle,
      accent_color: product.accent_color,
      is_featured: product.is_featured,
      price_cents: product.price_cents,
      image_url: product.image_url,
      gallery: product.gallery,
      specs: product.specs,
      variants: product.variants,
    })

    expect(payload.featured).toBe(true)
    expect(payload.specs).toMatchObject({
      subtitle: 'Compact, deliberate, ready to ship.',
      accent_color: '#FF5C4D',
      mounting: 'Gasket',
    })
    expect(payload.variants[0].attributes).toMatchObject({
      layout: 'ANSI 65%',
      switch_type: 'Linear',
      color: 'Graphite',
    })
  })

  it('nests checkout shipping and flattens order shipping snapshots', () => {
    expect(
      toCheckoutDto({
        items: [{ variant_id: 'variant-1', quantity: 2 }],
        shipping_name: 'Demo Developer',
        shipping_email: 'demo@switchyard.dev',
        shipping_address1: '404 Source Street',
        shipping_city: 'Portland',
        shipping_state: 'OR',
        shipping_postal_code: '97205',
        shipping_country: 'United States',
      }),
    ).toMatchObject({
      shipping: {
        full_name: 'Demo Developer',
        address_line1: '404 Source Street',
        state: 'OR',
      },
    })

    const order: OrderDto = {
      id: 'order-1',
      order_number: 'SW-20260802-TEST',
      status: 'paid',
      subtotal_cents: 39800,
      shipping_cents: 0,
      total_cents: 39800,
      shipping: {
        full_name: 'Demo Developer',
        email: 'demo@switchyard.dev',
        address_line1: '404 Source Street',
        city: 'Portland',
        state: 'OR',
        postal_code: '97205',
        country: 'United States',
      },
      items: [
        {
          id: 'item-1',
          product_name: 'Relay 65',
          variant_name: 'Graphite linear',
          sku: 'REL-65-LIN',
          unit_price_cents: 19900,
          quantity: 2,
          line_total_cents: 39800,
        },
      ],
      created_at: '2026-08-02T00:00:00Z',
      updated_at: '2026-08-02T00:00:00Z',
    }
    expect(normalizeOrderDetail(order)).toMatchObject({
      shipping_name: 'Demo Developer',
      shipping_state: 'OR',
      items: [{ subtotal_cents: 39800 }],
    })
  })
})
