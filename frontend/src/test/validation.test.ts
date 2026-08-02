import { checkoutSchema, loginSchema } from '../user-pages'

describe('login validation', () => {
  it('rejects malformed email addresses and short passwords', () => {
    const result = loginSchema.safeParse({
      email: 'not-an-email',
      password: 'short',
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.email?.[0]).toBe('Enter a valid email address.')
      expect(result.error.flatten().fieldErrors.password?.[0]).toBe(
        'Password must be at least 8 characters.',
      )
    }
  })

  it('accepts valid credentials', () => {
    expect(
      loginSchema.safeParse({
        email: 'developer@switchyard.dev',
        password: 'switchyard-strong',
      }).success,
    ).toBe(true)
  })
})

describe('checkout validation', () => {
  it('identifies missing shipping and contact fields', () => {
    const result = checkoutSchema.safeParse({
      shipping_name: '',
      shipping_email: 'broken',
      shipping_address1: '',
      shipping_address2: '',
      shipping_city: '',
      shipping_state: '',
      shipping_postal_code: '',
      shipping_country: '',
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      const fields = result.error.flatten().fieldErrors
      expect(fields.shipping_name).toBeDefined()
      expect(fields.shipping_email).toBeDefined()
      expect(fields.shipping_address1).toBeDefined()
      expect(fields.shipping_postal_code).toBeDefined()
      expect(fields.shipping_country).toBeDefined()
    }
  })

  it('accepts a complete shipping address', () => {
    expect(
      checkoutSchema.safeParse({
        shipping_name: 'Ada Lovelace',
        shipping_email: 'ada@example.com',
        shipping_address1: '123 Logic Lane',
        shipping_address2: '',
        shipping_city: 'Portland',
        shipping_state: 'OR',
        shipping_postal_code: '97205',
        shipping_country: 'United States',
      }).success,
    ).toBe(true)
  })
})
