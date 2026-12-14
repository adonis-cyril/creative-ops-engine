// The format registry. A format is a repeatable ad structure: fixed beats, fixed timing,
// a default cast and a visual style. Teams scale by adding formats here, not by writing
// every ad from scratch.
//
// Beat fields: id, seconds, shot (camera and framing; {lead} and {co} name the cast), purpose
// (what the beat must do) and line (a VO template). `leads` lists the characters who can
// front the format, which is what a creator-swap test rotates through. `cast[0]` is the
// default lead. The first beat always carries {hook}: that is the beat a hook swap replaces.
// Templates can use {hook}, {hook2}, {hook3}, {problem}, {insight}, {challenge},
// {resolution} (from the angle) and {product}, {brand}, {key_fact}, {dose}, {price},
// {offer}, {claim} (from the product). Lines are paced at 2.5 words per second or less.

export const formats = {
  MD: {
    id: 'MD',
    leads: ['MARA', 'DEV'],
    name: 'Mini-Drama',
    summary: 'A 45-second family scene with a conflict, a turn and the product as the quiet fix.',
    ratio: '9x16',
    style: 'cinematic handheld drama, natural light, shallow depth of field, 35mm look',
    cast: ['MARA', 'ROSA'],
    beats: [
      { id: 'cold_open', seconds: 4, shot: 'tight two-shot of {lead} and {co} across the dinner table', purpose: 'conflict in the first line', line: '{hook}' },
      { id: 'escalate', seconds: 8, shot: 'over-the-shoulder on {co}, {lead} reacting', purpose: 'the co-star pushes back', line: '{challenge}' },
      { id: 'turn', seconds: 8, shot: '{lead} slides the bottle across the table to {co}, insert on the label', purpose: 'introduce the product as the answer', line: 'Look at the label. It is {key_fact}. {dose}.' },
      { id: 'proof', seconds: 10, shot: '{co} reading the label, close on the face', purpose: 'one concrete reason to believe', line: 'So it {claim}. And it actually tells you how much is inside.' },
      { id: 'resolution', seconds: 9, shot: 'weeks later, {lead} at the kitchen counter, morning light', purpose: 'show the new routine, not a miracle', line: '{resolution}' },
      { id: 'cta', seconds: 6, shot: 'product on counter, hand picks it up', purpose: 'offer and action', line: '{offer}. Link below.' },
    ],
  },
  AX: {
    id: 'AX',
    leads: ['SPRIG'],
    name: 'Animated Character Explainer',
    summary: 'A 30-second stylized 3D character piece that teaches one idea, then sells.',
    ratio: '9x16',
    style: 'stylized 3D animation, soft global illumination, rounded shapes, warm palette, family-film look',
    cast: ['SPRIG'],
    beats: [
      { id: 'hook', seconds: 4, shot: '{lead} pops up from behind a coffee mug, looks into camera', purpose: 'pattern break', line: '{hook}' },
      { id: 'problem', seconds: 6, shot: '{lead} walks past a shelf of unlabeled bottles', purpose: 'name the problem in kid-simple words', line: 'Here is the thing. {insight}' },
      { id: 'teach', seconds: 7, shot: '{lead} points at a giant floating label, number 80% glows', purpose: 'teach the one fact', line: '{product} is {key_fact}. That number is the whole point.' },
      { id: 'benefit', seconds: 7, shot: '{lead} jumps into a capsule that lands next to breakfast', purpose: 'compliant benefit', line: 'It {claim}. {dose}. That is it.' },
      { id: 'cta', seconds: 6, shot: '{lead} sits on the bottle and waves', purpose: 'offer and action', line: '{offer}. Tap below.' },
    ],
  },
  UGC: {
    id: 'UGC',
    leads: ['MARA', 'DEV', 'ROSA'],
    name: 'UGC Problem-Solution',
    summary: 'A 30-second selfie-style creator video: problem, discovery, proof, offer.',
    ratio: '9x16',
    style: 'front-camera phone footage, slight handheld shake, natural room light, no grading',
    cast: ['MARA'],
    beats: [
      { id: 'hook', seconds: 4, shot: '{lead} selfie, mid-sentence, walking into the kitchen', purpose: 'stop the scroll', line: '{hook}' },
      { id: 'problem', seconds: 6, shot: '{lead} selfie at the counter', purpose: 'relatable pain', line: '{problem}' },
      { id: 'discovery', seconds: 7, shot: '{lead} holds bottle to camera, taps label', purpose: 'product plus one reason', line: 'Then I tried {product}. It is {key_fact}, right on the label.' },
      { id: 'routine', seconds: 7, shot: 'B-roll of capsules next to coffee, then back to {lead} selfie', purpose: 'show the habit', line: '{dose}. It {claim}. Just {price}.' },
      { id: 'cta', seconds: 6, shot: '{lead} selfie, pointing down', purpose: 'offer and action', line: '{offer}. Link below.' },
    ],
  },
  VSL: {
    id: 'VSL',
    leads: ['DEV', 'HANNAH', 'MARA'],
    name: 'Long-Form VSL Hook Pack',
    summary: 'Five 10-second openers that each splice onto the same long-form VSL body. Test the hook, keep the body.',
    ratio: '9x16',
    style: 'talking head, locked-off camera, clean home office, subtitles burned in',
    cast: ['DEV'],
    beats: [
      { id: 'hook_a', seconds: 10, shot: '{lead} talking head, medium close-up', purpose: 'hook variant A', line: '{hook} Stay with me for two minutes.' },
      { id: 'hook_b', seconds: 10, shot: '{lead} talking head, holds bottle', purpose: 'hook variant B', line: '{hook2} I will show you exactly why.' },
      { id: 'hook_c', seconds: 10, shot: '{lead} talking head, whiteboard behind', purpose: 'hook variant C', line: '{hook3} Here is what I found.' },
      { id: 'hook_d', seconds: 10, shot: 'B-roll of label macro, VO only', purpose: 'hook variant D', line: 'Most people buy milk thistle without checking one number. It should say {key_fact}.' },
      { id: 'hook_e', seconds: 10, shot: '{lead} talking head, direct to lens', purpose: 'hook variant E', line: '{problem} If that sounds familiar, stay for two minutes.' },
      { id: 'bridge', seconds: 5, shot: 'title card into VSL body', purpose: 'splice point into the shared body', line: 'Here is the full story.' },
    ],
  },
  FP: {
    id: 'FP',
    leads: ['HANNAH'],
    name: 'Founder Authority Proof',
    summary: 'A 40-second founder piece: why the product exists, how it is made, one hard number.',
    ratio: '4x5',
    style: 'documentary, natural light, slow push-ins, real production space',
    cast: ['HANNAH'],
    beats: [
      { id: 'hook', seconds: 4, shot: '{lead} at the stainless table, looks up', purpose: 'credibility hook', line: '{hook}' },
      { id: 'origin', seconds: 9, shot: '{lead} walking past raw-ingredient bins', purpose: 'why it exists', line: 'I started {brand} for one reason. {insight}' },
      { id: 'process', seconds: 10, shot: '{lead} hands opening a bin, macro on seeds', purpose: 'show how it is made', line: 'Every batch of {product} is {key_fact}, and we print it on the front.' },
      { id: 'claim', seconds: 9, shot: '{lead} to lens', purpose: 'compliant benefit plus routine', line: 'It {claim}. {dose}. Nothing hidden in a blend.' },
      { id: 'cta', seconds: 8, shot: 'bottle on table, {lead} slides it forward', purpose: 'offer and action', line: '{offer}. Try it for a month and decide.' },
    ],
  },
  MB: {
    id: 'MB',
    leads: ['DEV', 'MARA'],
    name: 'Myth-Buster',
    summary: 'A 25-second myth versus fact piece with bold on-screen text.',
    ratio: '9x16',
    style: 'talking head with large kinetic captions, punchy jump cuts',
    cast: ['DEV'],
    beats: [
      { id: 'myth', seconds: 4, shot: '{lead} talking head, hook text stamped on screen', purpose: 'open on what people assume', line: '{hook}' },
      { id: 'fact', seconds: 6, shot: 'label macro, FACT stamp', purpose: 'correct it with one number', line: 'Here is the fact. Good milk thistle is {key_fact}.' },
      { id: 'why', seconds: 8, shot: '{lead} talking head, counts on fingers', purpose: 'why it matters to the viewer', line: 'Most labels never print that number. This one puts it on the front.' },
      { id: 'cta', seconds: 7, shot: '{lead} holds bottle to camera', purpose: 'offer and action', line: 'It {claim}. {offer}.' },
    ],
  },
};

export function getFormat(id) {
  const format = formats[id];
  if (!format) {
    throw new Error(`Unknown format "${id}". Use one of: ${Object.keys(formats).join(', ')}.`);
  }
  return format;
}

export function formatLength(format) {
  return format.beats.reduce((sum, beat) => sum + beat.seconds, 0);
}
