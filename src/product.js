// Demo product, hook angles and character bible. Swap this file for a real brand.
// The brand is fictional on purpose: the demo performance data must never read as a real company's numbers.

export const product = {
  brand: 'Northfield Botanicals',
  name: 'Milk Thistle Extract Capsules',
  short: 'Milk Thistle',
  spoken: 'Northfield milk thistle',
  key_fact: 'standardized to 80% silymarin',
  dose: 'two capsules with breakfast',
  price_per_day: '$0.83 a day on subscription',
  offer: '30% off your first subscription box, cancel any time',
  landing_url: 'https://example.com/milk-thistle',
  approved_claims: [
    'supports healthy liver function',
    'supports the body\'s natural detoxification processes',
    'provides antioxidant support',
  ],
  disclaimer:
    'These statements have not been evaluated by the Food and Drug Administration. This product is not intended to diagnose, treat, cure, or prevent any disease.',
};

// A hook angle is the reason a viewer should care in the first two seconds. Each angle
// also carries the lines a format needs from it, written to be spoken as they are:
//   problem     first person, the speaker's own experience (UGC, VSL)
//   insight     a plain observation anyone can say (animated explainer, founder)
//   challenge   the co-star pushing back in a mini-drama
//   resolution  the lead's closing line in a mini-drama
// Every line must fit its beat at 2.5 words per second; a test checks all combinations.
export const angles = {
  ROUTINE: {
    label: 'Morning routine',
    problem: 'My mornings were coffee and a rush. Nothing in them was for me.',
    insight: 'Most supplement habits fall apart because they take too much effort.',
    challenge: 'You bought another bottle? You quit the last one in a week.',
    resolution: 'It sits next to my coffee now. Two capsules, done before I leave.',
    hooks: [
      'I added one thing to my morning routine. It stuck.',
      'The two-capsule habit I never skip now.',
      'My routine had coffee, water and nothing for my liver.',
    ],
  },
  INGREDIENT: {
    label: 'Ingredient proof',
    problem: 'I bought milk thistle for years without knowing what was in it.',
    insight: 'Most milk thistle labels never say how much silymarin is inside.',
    challenge: 'They all look the same. Why does this one cost more?',
    resolution: 'Same price as the old one, and now I know what I am taking.',
    hooks: [
      'Flip your milk thistle bottle over. Look for one number.',
      'No silymarin number on the label? Watch this first.',
      'Two milk thistle bottles, same price, not the same product.',
    ],
  },
  SKEPTIC: {
    label: 'Skeptic converted',
    problem: 'I thought supplements were a waste of money. Most of them were.',
    insight: 'Most supplements never tell you what you are actually paying for.',
    challenge: 'You bought another bottle? What happened to the last three?',
    resolution: 'This one\'s still next to my coffee. That\'s more than I can say for the others.',
    hooks: [
      'I was the biggest supplement skeptic in my family.',
      'I bought this to prove my sister wrong.',
      'I cancel every subscription. Except this one.',
    ],
  },
  PRICE: {
    label: 'Cost per day',
    problem: 'My supplement shelf cost more each month than my phone bill.',
    insight: 'Most supplement shelves cost more each month than a phone bill.',
    challenge: 'Another supplement? How much is this one costing you?',
    resolution: 'It works out to 83 cents a day. My coffee costs more.',
    hooks: [
      'Less per day than the oat milk in my latte.',
      'I did the math on my supplement shelf. One survived.',
      '83 cents a day. That is the whole pitch.',
    ],
  },
  SOCIAL: {
    label: 'Someone asked',
    problem: 'Everyone at dinner had a wellness opinion. Nobody had a plan.',
    insight: 'Everyone has a wellness opinion. Almost nobody has a simple plan.',
    challenge: 'Everyone keeps asking what you take now. So what is it?',
    resolution: 'Now I reorder for three people instead of one.',
    hooks: [
      'My mom asked what I take. So here it is.',
      'Three people at brunch asked about this bottle.',
      'My trainer saw this bottle and said one word.',
    ],
  },
  LABEL: {
    label: 'Read the label',
    problem: 'I could never tell how much of anything was in my capsules.',
    insight: 'Proprietary blends hide how much of each ingredient you get.',
    challenge: 'What is actually in these? The label just says blend.',
    resolution: 'One ingredient, one dose, printed on the front. I can live with that.',
    hooks: [
      'Proprietary blend is the most expensive phrase in wellness.',
      'Supplement labels are written to confuse you. Not this one.',
      'Read this label with me in under ten seconds.',
    ],
  },
};

// Consistency tokens are pasted into every image and video prompt so a character
// looks the same across scenes, hooks and iterations.
export const characters = {
  MARA: {
    token: 'CHR-MARA-01',
    name: 'Mara',
    role: 'UGC creator, 34, project manager and mother of one',
    look: 'shoulder-length dark brown hair, warm olive skin, light freckles, small gold hoop earrings',
    wardrobe: 'oatmeal knit sweater, thin gold necklace',
    setting: 'bright apartment kitchen, white oak counter, morning window light',
    voice: 'warm, quick, a little dry, talks like she is texting a friend',
    seed: 41827,
    negative: 'no heavy makeup, no studio backdrop, no logo changes, no extra fingers',
  },
  DEV: {
    token: 'CHR-DEV-01',
    name: 'Dev',
    role: 'skeptic, 41, high-school chemistry teacher',
    look: 'short black hair greying at the temples, trimmed beard, rectangular black glasses',
    wardrobe: 'navy overshirt over a grey t-shirt',
    setting: 'home office with a cluttered bookshelf and a desk lamp',
    voice: 'measured, deadpan, explains like a teacher',
    seed: 99102,
    negative: 'no lab coat, no white teeth glare, no stock-photo smile',
  },
  ROSA: {
    token: 'CHR-ROSA-01',
    name: 'Rosa',
    role: 'mother in the mini-drama, 62, retired nurse',
    look: 'silver bob haircut, reading glasses on a beaded chain, laugh lines',
    wardrobe: 'sage green cardigan, white blouse',
    setting: 'family dining table, warm evening light, half-finished dinner',
    voice: 'blunt and loving, the person who says what everyone is thinking',
    seed: 52210,
    negative: 'no hospital setting, no medical uniform, no frailty',
  },
  SPRIG: {
    token: 'CHR-SPRIG-01',
    name: 'Sprig',
    role: 'animated mascot, a small milk thistle flower with a purple crown and leaf arms',
    look: 'stylized 3D animated character, soft rounded shapes, big expressive eyes, matte purple petals',
    wardrobe: 'none',
    setting: 'warm stylized kitchen counter at character scale, soft global illumination',
    voice: 'bright, curious, slightly nerdy',
    seed: 7731,
    negative: 'no realistic human anatomy, no organ imagery, no medical cross-sections',
  },
  HANNAH: {
    token: 'CHR-HANNAH-01',
    name: 'Hannah',
    role: 'founder figure, 38, formulator and brand owner',
    look: 'auburn hair in a low ponytail, clear skin, minimal makeup',
    wardrobe: 'white linen shirt, rolled sleeves',
    setting: 'small production room with labelled raw-ingredient bins and a stainless table',
    voice: 'calm and specific, uses numbers, never hypes',
    seed: 30419,
    negative: 'no lab coat, no fake certificates on the wall, no doctor styling',
  },
};
