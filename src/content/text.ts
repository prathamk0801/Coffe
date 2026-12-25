import type { DrinkId, MachineMode, Weather } from '../store/useCoffeeStore'

/**
 * Headlines and copy of every section. In headlines, *stars* mark the italic words.
 * Labels of small controls stay next to their buttons in src/sections.
 */
export const HERO = {
  title: ['Brewed', 'in depth'],
  left: 'Specialty coffee house',
  right: 'Roasted weekly · Est. 2019',
  intro: 'Single-origin beans, roasted in small batches and poured with obsessive care. Move your mouse to tilt the cup, then scroll to drop the beans in.',
  menuButton: 'Explore the menu',
  buildButton: 'Build your cup',
  facts: [
    ['18h', 'Cold brew steep'],
    ['94°', 'Pour temperature'],
    ['04', 'Origins on bar'],
  ],
  drop: { title: 'Plop.', text: "Every cup starts with a bean that's been looked after for 18 months." },
}

export const POUR = {
  label: 'The ritual',
  title: 'Poured, *not* rushed.',
  steps: [
    { title: 'Bloom', text: 'A splash of 94° water wakes the grounds. Thirty seconds to breathe out CO₂.', time: '0:00 – 0:30' },
    { title: 'Spiral pour', text: 'Slow, steady circles from the centre out. The gooseneck keeps the flow thin as thread.', time: '0:30 – 2:15' },
    { title: 'Serve', text: 'Swirl, rest a moment, and drink while the aromatics are still loud.', time: '2:15 – 3:00' },
  ],
}

export const MENU_TEXT = {
  label: 'The menu',
  title: 'Spin it. *Slice it.* Sip it.',
  intro:
    "Every drink on the bar, modelled in 3D. Drag to turn it all the way round, open the cross-section to see what's inside, and watch the latte art pour.",
  /** run along the band above, after the drinks of the menu */
  alsoServed: ['Flat White', 'Cortado', 'Affogato'],
}

export const BUILD = {
  label: 'Build your coffee',
  title: 'Your cup, *your rules.*',
  intro: 'Pick a size, a milk, some sweetness and a temperature. The cup on the left is built live: watch the layers settle, the ice drop and the sugar land.',
}

export const MACHINE = {
  label: 'The machine room',
  title: 'Pull your own *shot.*',
  intro: 'Three steps from whole bean to a finished cortado, the way our baristas do it. Press the button, or tap the numbered markers on the machine.',
  /** in the order they run (see MACHINE_STEPS in the store) */
  steps: [
    {
      mode: 'grinding',
      title: 'Grind',
      spec: '18 g · fine',
      desc: 'Burrs crush the beans to the texture of fine sand, seconds before brewing so nothing goes stale.',
      cta: 'Grind the beans',
      running: 'Grinding the beans',
    },
    {
      mode: 'brewing',
      title: 'Brew',
      spec: '9 bar · 28 s',
      desc: 'Water at 93 °C is pressed through the coffee, pulling 36 g of syrupy espresso with a hazel crema.',
      cta: 'Pull the shot',
      running: 'Pulling the shot',
    },
    {
      mode: 'steaming',
      title: 'Steam & pour',
      spec: 'Milk to 65 °C',
      desc: 'The wand spins cold milk into glossy micro-foam, then it’s poured over the shot with a heart on top.',
      cta: 'Steam & pour the milk',
      running: 'Steaming the milk',
    },
  ] satisfies { mode: Exclude<MachineMode, 'idle'>; title: string; spec: string; desc: string; cta: string; running: string }[],
}

export const SHOP = {
  label: 'Take it home',
  title: 'Fresh roast, *door to door.*',
  rating: '4.9 · 312 reviews',
}

export const MOOD: {
  label: string
  title: string
  intro: string
  /** what is served in which weather */
  weather: Record<Weather, { label: string; drink: DrinkId; title: string; copy: string }>
} = {
  label: 'Weather & mood',
  title: "What's it like *outside?*",
  intro: "Tell us the weather, or let us check, and we'll pour the right cup.",
  weather: {
    rainy: {
      label: 'Rainy',
      drink: 'latte',
      title: 'Velvet Latte, extra hot',
      copy: 'Grey skies call for something to wrap your hands around. Silky, warm and slow.',
    },
    sunny: { label: 'Sunny', drink: 'coldbrew', title: '18h Cold Brew on ice', copy: 'Crisp, clean and cold. Clear ice and sweet cream for the bright days.' },
    cloudy: { label: 'Cloudy', drink: 'cappuccino', title: 'Cloud Cappuccino', copy: 'A deep cap of foam for a soft, muffled kind of day.' },
    night: {
      label: 'Night',
      drink: 'mocha',
      title: 'Decaf Ember Mocha',
      copy: 'All the chocolate, none of the 3am thoughts. Dusted with cocoa under the stars.',
    },
  },
}

export const FOOTER = {
  title: 'Come in, *sit down.*',
  subtitle: "We'll get the kettle on.",
  newsletter: 'Your email for roast drops',
  /** run along the band above, after the opening hours */
  news: ['Fresh roast every Thursday', 'Free refills before 9', 'Dogs welcome'],
  credit: 'Built with three.js.',
  signOff: 'Made with beans, love and a lot of milk.',
}
