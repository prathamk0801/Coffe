import { describe, expect, it } from 'vitest'
import { CAFE } from '../src/content/cafe'
import { seoTags } from '../vite.seo'

const tags = (over: Partial<typeof CAFE>) => JSON.stringify(seoTags({ ...CAFE, ...over }, 'Title', 'Text'))

describe('tags for search engines and link previews', () => {
  it('gives previews a full picture address once the domain is known', () => {
    expect(tags({ url: 'https://example.com' })).toContain('https://example.com/share.jpg')
    expect(tags({ url: '' })).not.toContain('canonical')
  })
  it("never publishes the made-up address as the café's details", () => {
    expect(tags({ url: 'https://example.com', placeholder: true })).not.toContain('ld+json')
    const real = tags({ url: 'https://example.com', placeholder: false })
    expect(real).toContain('CafeOrCoffeeShop')
    expect(real).toContain('Mo-Su 07:00-22:00')
  })
  it('has no slash at the end of the address', () => expect(CAFE.url.endsWith('/')).toBe(false))
})
