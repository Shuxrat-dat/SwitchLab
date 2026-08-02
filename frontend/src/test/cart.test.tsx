import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CartProvider, CART_STORAGE_KEY, useCart } from '../contexts'
import type { CartItem } from '../types'

const storedItem: CartItem = {
  productId: 1,
  productSlug: 'relay-65',
  productName: 'Relay 65',
  productSubtitle: 'Compact keyboard',
  accentColor: '#2957FF',
  variant: {
    id: 11,
    sku: 'REL-65',
    name: 'Graphite',
    layout: 'ANSI',
    switch_type: 'Linear',
    color: 'Graphite',
    price_cents: 12500,
    stock: 8,
    attributes: {
      layout: 'ANSI',
      switch_type: 'Linear',
      color: 'Graphite',
    },
  },
  quantity: 2,
}

function CartProbe() {
  const cart = useCart()
  return (
    <div>
      <output aria-label="Item count">{cart.itemCount}</output>
      <output aria-label="Cart total">{cart.subtotalCents}</output>
      <button type="button" onClick={() => cart.setQuantity(storedItem.variant.id, 3)}>
        Set three
      </button>
    </div>
  )
}

describe('cart persistence and totals', () => {
  it('hydrates stored items, computes totals, and persists quantity changes', async () => {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ items: [storedItem] }))
    const user = userEvent.setup()

    render(
      <CartProvider>
        <CartProbe />
      </CartProvider>,
    )

    expect(screen.getByLabelText('Item count')).toHaveTextContent('2')
    expect(screen.getByLabelText('Cart total')).toHaveTextContent('25000')

    await user.click(screen.getByRole('button', { name: 'Set three' }))
    expect(screen.getByLabelText('Item count')).toHaveTextContent('3')
    expect(screen.getByLabelText('Cart total')).toHaveTextContent('37500')

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) ?? '{}') as {
        items?: CartItem[]
      }
      expect(saved.items?.[0]?.quantity).toBe(3)
    })
  })
})
