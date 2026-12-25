/** Who and where the café is. Every place on the page that shows one of these reads it from here. */
export const CAFE = {
  name: 'Velvet Crema',
  /**
   * Where the site is published, like 'https://example.com' (no slash at the end). Empty until the
   * domain is known. With it the build adds the sitemap and the address that link previews need.
   */
  url: '',
  /** The address, phone and links below are made up. Set to false once they are real: only then are search engines told about them. */
  placeholder: true,
  /** opening hours, every day, 24-hour clock */
  opens: 7,
  closes: 22,
  address: "14 Roaster's Lane, Old Town",
  email: 'hello@velvetcrema.cafe',
  phone: '+1 (555) 014-2019',
  social: [
    { label: 'Instagram', url: '#' },
    { label: 'TikTok', url: '#' },
  ],
}

const clock = (hour: number) => `${String(hour).padStart(2, '0')}:00`
export const HOURS = `${clock(CAFE.opens)}–${clock(CAFE.closes)}`
export const isOpen = (at: Date) => at.getHours() >= CAFE.opens && at.getHours() < CAFE.closes

/** Sections the navigation (short label) and the footer (long label) link to, in page order. */
export const LINKS = [
  { id: 'menu', number: '02', nav: 'Menu', footer: 'Menu' },
  { id: 'build', number: '03', nav: 'Build', footer: 'Build a cup' },
  { id: 'machine', number: '04', nav: 'Machine', footer: 'Machine room' },
  { id: 'shop', number: '05', nav: 'Shop', footer: 'Beans' },
  { id: 'mood', number: '06', nav: 'Mood', footer: 'Weather pour' },
]
