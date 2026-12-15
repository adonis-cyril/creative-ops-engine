// Which photo, and which part of it, stands for a creative or a scene.
// A frame is [shot number, zoom, focus point]. The focus point stays put while zooming.

const PORTRAITS = {
  MARA: [[6], [6, 1.9, '58% 30%'], [7], [8, 1.3, '56% 30%']],
  DEV: [[4, 1.3, '55% 20%'], [4, 2.3, '54% 22%'], [4], [4, 1.7, '54% 24%']],
  HANNAH: [[2], [2, 1.9, '52% 26%'], [2, 1.8, '56% 82%'], [2, 1.3, '52% 30%']],
  // No portrait of Rosa exists yet, so her ads show the product instead of someone else's face.
  ROSA: [[3], [5, 1.7, '60% 85%'], [3, 1.7, '52% 45%'], [5]],
};

const portrait = (lead, n) => PORTRAITS[lead]?.[n] ?? [1];

const COVERS = {
  MD: { MARA: [[0], [0, 1.7, '88% 45%'], [0, 1.2, '60% 60%']], DEV: [[0, 1.7, '12% 45%']] },
  AX: { SPRIG: [[1], [1, 1.5, '28% 55%']] },
  UGC: { MARA: [[6], [8], [6, 1.7, '60% 28%'], [7]], DEV: [[4, 1.8, '54% 22%'], [4]], ROSA: [[5, 1.5, '20% 60%']] },
  VSL: { DEV: [[3], [3, 1.6, '48% 45%']] },
  FP: { HANNAH: [[2], [2, 1.5, '52% 26%']] },
  MB: { DEV: [[5]], MARA: [[5, 1.8, '60% 90%']] },
};

const FORMAT_SHOTS = { MD: [0], AX: [1, 1, '50% 62%'], UGC: [2, 1, '50% 22%'], VSL: [3, 1, '50% 44%'], FP: [4, 1, '50% 18%'], MB: [5, 1, '50% 40%'] };
const AVATARS = { MARA: [6, 2.6, '62% 30%'], DEV: [4, 3.4, '54% 22%'], HANNAH: [2, 2.6, '52% 25%'], SPRIG: [1, 2, '32% 50%'] };

const SCENES = {
  MD: (lead) => [[0], [0, 1.8, '88% 45%'], [0, 2.4, '50% 82%'], [3, 1.5, '50% 45%'], portrait(lead, 0), [7, 1.9, '35% 90%']],
  AX: () => [[1], [1, 1.8, '90% 65%'], [1, 2, '30% 52%'], [5, 1.5, '60% 85%'], [1, 1.35, '45% 70%']],
  UGC: (lead) => [portrait(lead, 0), portrait(lead, 1), portrait(lead, 2), [5], portrait(lead, 3)],
  VSL: (lead) => [portrait(lead, 0), portrait(lead, 2), portrait(lead, 3), [3, 1.6, '50% 45%'], portrait(lead, 1), [5]],
  FP: (lead) => [portrait(lead, 0), portrait(lead, 1), [5, 1.8, '60% 88%'], portrait(lead, 3), [3]],
  MB: (lead) => [portrait(lead, 0), [3, 1.6, '50% 45%'], portrait(lead, 1), portrait(lead, 2)],
};

export const formatFrame = (format) => FORMAT_SHOTS[format] ?? [3];
export const avatarFrame = (lead) => AVATARS[lead] ?? null;
export const sceneFrame = (brief, i) => SCENES[brief.format]?.(brief.lead)[i] ?? portrait(brief.lead, 0);

// Ads with the same format and lead take turns through that pair's frames, so neighbours differ.
export function coverFrame(creative, all) {
  const frames = COVERS[creative.format]?.[creative.lead] ?? [portrait(creative.lead, 0)];
  const turn = all.filter((c) => c.format === creative.format && c.lead === creative.lead).findIndex((c) => c.id === creative.id);
  return frames[Math.max(turn, 0) % frames.length];
}

// The server marks every file no-store, so a re-rendered <img> would download again and flash.
// Holding each photo as a blob keeps it in memory for the life of the page.
const urls = new Map();

export async function loadShots() {
  await Promise.all([...Array(9).keys()].map(async (n) => {
    const path = `shots/shot-${n}.jpg`;
    const res = await fetch(path).catch(() => null);
    urls.set(n, res?.ok ? URL.createObjectURL(await res.blob()) : path);
  }));
}

export function picture([shot, zoom = 1, at = '50% 50%'], alt = '') {
  return `<span class="shot"><img src="${urls.get(shot)}" alt="${alt}" decoding="sync" style="object-position:${at};transform:scale(${zoom});transform-origin:${at}"></span>`;
}
