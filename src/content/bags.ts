/** The printed designs that src/three/CoffeeBag.tsx can draw. */
export type BagDesign = 'zenith' | 'harbor' | 'cocoa' | 'crimson'

export interface BagProduct {
  name: string
  origin: string
  roast: 'Light' | 'Medium' | 'Dark'
  notes: string
  /** the bag's main colour (swatch + page glow) */
  color: string
  ink: string
  price: number
  process: string
  altitude: string
  design: BagDesign
}

export const BAGS: BagProduct[] = [
  {
    name: 'Yirgacheffe',
    origin: 'Ethiopia',
    roast: 'Light',
    notes: 'Jasmine · Bergamot · Peach',
    color: '#167a5b',
    ink: '#0f3d2e',
    price: 18,
    process: 'Washed',
    altitude: '1,950 m',
    design: 'zenith',
  },
  {
    name: 'Huila',
    origin: 'Colombia',
    roast: 'Medium',
    notes: 'Red apple · Panela · Cocoa',
    color: '#2f6db0',
    ink: '#f4f1ea',
    price: 16,
    process: 'Honey',
    altitude: '1,700 m',
    design: 'harbor',
  },
  {
    name: 'Midnight',
    origin: 'House Espresso',
    roast: 'Dark',
    notes: 'Dark chocolate · Molasses · Smoke',
    color: '#1b1817',
    ink: '#e9dcc6',
    price: 15,
    process: 'Blend',
    altitude: '1,400 m',
    design: 'cocoa',
  },
  {
    name: 'Sakura',
    origin: 'Kenya · Seasonal',
    roast: 'Light',
    notes: 'Blackcurrant · Hibiscus · Lime',
    color: '#7a1d33',
    ink: '#f1d9dc',
    price: 21,
    process: 'Natural',
    altitude: '2,050 m',
    design: 'crimson',
  },
]
