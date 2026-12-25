import type { HtmlTagDescriptor, Plugin } from 'vite'
import { CAFE } from './src/content/cafe'

const hour = (h: number) => `${String(h).padStart(2, '0')}:00`

interface Details {
  name: string
  url: string
  placeholder: boolean
  opens: number
  closes: number
  address: string
  email: string
  phone: string
  social: { label: string; url: string }[]
}

/** Tags for link previews and search engines, from the café's details. */
export function seoTags(cafe: Details, title: string, description: string): HtmlTagDescriptor[] {
  const meta = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'meta', attrs, injectTo: 'head' })
  const tags = [
    meta({ property: 'og:type', content: 'website' }),
    meta({ property: 'og:site_name', content: cafe.name }),
    meta({ property: 'og:title', content: title }),
    meta({ property: 'og:description', content: description }),
    meta({ property: 'og:image', content: `${cafe.url}/share.jpg` }),
    meta({ property: 'og:image:width', content: '1200' }),
    meta({ property: 'og:image:height', content: '630' }),
    meta({ property: 'og:image:alt', content: 'A latte with a leaf poured on top, coffee beans falling around it' }),
    meta({ name: 'twitter:card', content: 'summary_large_image' }),
  ]
  if (cafe.url) {
    tags.push(meta({ property: 'og:url', content: `${cafe.url}/` }))
    tags.push({ tag: 'link', attrs: { rel: 'canonical', href: `${cafe.url}/` }, injectTo: 'head' })
  }
  if (cafe.url && !cafe.placeholder) {
    const details = {
      '@context': 'https://schema.org',
      '@type': 'CafeOrCoffeeShop',
      name: cafe.name,
      url: `${cafe.url}/`,
      image: `${cafe.url}/share.jpg`,
      address: cafe.address,
      telephone: cafe.phone,
      email: cafe.email,
      openingHours: `Mo-Su ${hour(cafe.opens)}-${hour(cafe.closes)}`,
      sameAs: cafe.social.map((s) => s.url).filter((u) => u.startsWith('https://')),
    }
    // "<" can't close the script element this way
    tags.push({ tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(details).replaceAll('<', '\\u003c'), injectTo: 'head' })
  }
  return tags
}

/** Adds the tags to index.html, and robots.txt and (once the address is known) sitemap.xml to the build. */
export function seo(): Plugin {
  return {
    name: 'velvet-crema-seo',
    transformIndexHtml(html, { path }) {
      if (!path.endsWith('index.html')) return
      const title = html.match(/<title>(.*?)<\/title>/)?.[1] ?? CAFE.name
      const description = html.match(/name="description" content="(.*?)"/)?.[1] ?? ''
      return seoTags(CAFE, title, description)
    },
    generateBundle() {
      const add = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source })
      add('robots.txt', `User-agent: *\nAllow: /\n${CAFE.url ? `\nSitemap: ${CAFE.url}/sitemap.xml\n` : ''}`)
      if (!CAFE.url) return
      add(
        'sitemap.xml',
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${CAFE.url}/</loc></url>\n</urlset>\n`,
      )
    },
  }
}
