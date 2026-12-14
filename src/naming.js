// Meta ad naming convention. The name carries every field the learning log needs, so a
// plain Ads Manager export can be joined back to the creative that made it.
//
// Pattern: YYMMDD_FORMAT_ANGLE_H{hook}_{CREATOR}_{seconds}s_{ratio}_v{version}
// Example: 261214_UGC_SKEPTIC_H2_MARA_30s_9x16_v1

const pattern = /^(\d{6})_([A-Z]+)_([A-Z]+)_H(\d+)_([A-Z0-9-]+)_(\d+)s_(\d+x\d+)_v(\d+)$/;

export function buildName({ date, format, angle, hook, creator, seconds, ratio, version }) {
  const yymmdd = date.replaceAll('-', '').slice(2);
  const clean = (s) => String(s).toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return `${yymmdd}_${clean(format)}_${clean(angle)}_H${hook}_${clean(creator)}_${seconds}s_${ratio}_v${version}`;
}

export function parseName(name) {
  const m = String(name).trim().match(pattern);
  if (!m) return null;
  const [, yymmdd, format, angle, hook, creator, seconds, ratio, version] = m;
  return {
    date: `20${yymmdd.slice(0, 2)}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`,
    format,
    angle,
    hook: Number(hook),
    creator,
    seconds: Number(seconds),
    ratio,
    version: Number(version),
  };
}
