import type { MenuDrink } from '../lib/drinks'

/** What the drinks are made of, as colours in the 3D cup. */
export const C = {
  espresso: '#2b140a',
  crema: '#a0602f',
  milk: '#e9dcc6',
  foam: '#f1e8da',
  chocolate: '#3d1c10',
  coldbrew: '#1f0f07',
  cream: '#e9d8bd',
  water: '#3b1d0f',
}

export const MENU: MenuDrink[] = [
  {
    id: 'latte',
    name: 'Velvet Latte',
    kicker: 'Silky · Mellow',
    description: 'A double ristretto folded into micro-textured milk, finished with a rosetta.',
    price: 4.8,
    notes: ['Caramel', 'Hazelnut', 'Milk chocolate'],
    recipe: {
      vessel: 'cup',
      layers: [
        { label: 'Espresso', color: C.espresso, h: 0.22 },
        { label: 'Steamed milk', color: C.milk, h: 0.58, rough: 0.6 },
        { label: 'Micro-foam', color: C.foam, h: 0.2, rough: 0.9 },
      ],
      art: 'leaf',
      foam: '#9a5a2c',
      ice: 0,
      sugar: 0,
      fill: 0.95,
    },
  },
  {
    id: 'cappuccino',
    name: 'Cloud Cappuccino',
    kicker: 'Airy · Bold',
    description: 'Equal thirds of espresso, milk and a deep cap of foam. Poured with a heart.',
    price: 4.4,
    notes: ['Cocoa', 'Toasted almond', 'Cream'],
    recipe: {
      vessel: 'cup',
      layers: [
        { label: 'Espresso', color: C.espresso, h: 0.33 },
        { label: 'Steamed milk', color: C.milk, h: 0.3, rough: 0.6 },
        { label: 'Thick foam', color: C.foam, h: 0.37, rough: 0.95 },
      ],
      art: 'heart',
      foam: '#8f532a',
      ice: 0,
      sugar: 0,
      fill: 0.97,
    },
  },
  {
    id: 'coldbrew',
    name: '18h Cold Brew',
    kicker: 'Crisp · Clean',
    description: 'Steeped for eighteen hours, poured over clear ice and crowned with sweet cream.',
    price: 5.2,
    notes: ['Dark cherry', 'Molasses', 'Cacao nib'],
    recipe: {
      vessel: 'glass',
      layers: [
        { label: 'Cold brew', color: C.coldbrew, h: 0.78 },
        { label: 'Sweet cream', color: C.cream, h: 0.22, rough: 0.7 },
      ],
      art: 'none',
      ice: 6,
      sugar: 0,
      fill: 0.92,
    },
  },
  {
    id: 'mocha',
    name: 'Ember Mocha',
    kicker: 'Rich · Indulgent',
    description: 'Single-origin chocolate, espresso and steamed milk under a cocoa-dusted crown.',
    price: 5.4,
    notes: ['Dark chocolate', 'Orange peel', 'Vanilla'],
    recipe: {
      vessel: 'cup',
      layers: [
        { label: 'Chocolate', color: C.chocolate, h: 0.18 },
        { label: 'Espresso', color: C.espresso, h: 0.24 },
        { label: 'Steamed milk', color: '#d9bfa0', h: 0.38, rough: 0.6 },
        { label: 'Foam crown', color: C.foam, h: 0.2, rough: 0.95 },
      ],
      art: 'tulip',
      foam: '#6e3a1d',
      dust: true,
      ice: 0,
      sugar: 0,
      fill: 0.96,
    },
  },
]

/* Build your own: labels, prices and the colour each choice has in the cup */
export const MILKS = {
  none: { label: 'No milk', color: C.espresso, price: 0 },
  whole: { label: 'Whole', color: '#f1e6d4', price: 0.4 },
  oat: { label: 'Oat', color: '#e4cfa6', price: 0.7 },
  almond: { label: 'Almond', color: '#ead8bb', price: 0.7 },
} as const

export const SYRUPS = {
  none: { label: 'None', color: '#000000', price: 0 },
  vanilla: { label: 'Vanilla', color: '#e9c98a', price: 0.6 },
  caramel: { label: 'Caramel', color: '#b8692a', price: 0.6 },
  hazelnut: { label: 'Hazelnut', color: '#7c4a26', price: 0.6 },
} as const

export const SIZES = {
  S: { label: 'Small', oz: '8 oz', scale: 0.82, price: 3.4 },
  M: { label: 'Medium', oz: '12 oz', scale: 1, price: 4.1 },
  L: { label: 'Large', oz: '16 oz', scale: 1.16, price: 4.8 },
} as const
