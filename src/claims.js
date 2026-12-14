// Claims check for supplement ad copy. It catches the two things that most often get
// supplement ads rejected or create legal risk: disease claims (FDA/FTC) and copy that
// asserts a viewer's health condition (Meta's personal attributes policy).
// It is a first filter for an editor, not legal review.

const rules = [
  { id: 'disease_claim', severity: 'block', pattern: /\b(cures?|cured|treats?|treatment|heals?|reverses?|prevents?)\b/i, why: 'Disease claims are not allowed for supplements. Use structure/function wording such as "supports healthy liver function".' },
  { id: 'named_disease', severity: 'block', pattern: /\b(fatty liver|cirrhosis|hepatitis|diabetes|cancer|disease)\b/i, why: 'Naming a disease next to the product implies a disease claim.' },
  { id: 'guarantee', severity: 'block', pattern: /\b(guarantee[ds]?|100% effective|works for everyone|instant results?)\b/i, why: 'Absolute promises are not substantiable.' },
  { id: 'clinical_unsourced', severity: 'warn', pattern: /\b(clinically (proven|tested)|doctor[- ]recommended|scientifically proven)\b/i, why: 'Needs a specific, citable study or a named source before it can run.' },
  { id: 'weight_number', severity: 'block', pattern: /\b(lose|lost|drop(ped)?)\s+\d+\s*(lbs?|pounds|kg|kilos)\b/i, why: 'Specific weight-loss outcomes need substantiation and are off-label for this product.' },
  { id: 'detox_absolute', severity: 'warn', pattern: /\b(flush(es)? (out )?toxins|cleanse your liver|detox your liver)\b/i, why: 'Use "supports the body\'s natural detoxification processes" instead.' },
  { id: 'personal_attribute', severity: 'warn', pattern: /\b(are you|do you have|you suffer from|your (damaged|unhealthy|sick))\b[^.?!]{0,40}\b(liver|bloat|toxins?|condition|health)\b/i, why: 'Meta rejects copy that asserts or implies the viewer\'s health condition. Talk about the speaker, not the viewer.' },
];

export function checkClaims(text) {
  const flags = [];
  for (const rule of rules) {
    const match = text.match(rule.pattern);
    if (match) {
      flags.push({ rule: rule.id, severity: rule.severity, match: match[0], why: rule.why });
    }
  }
  const verdict = flags.some((f) => f.severity === 'block') ? 'block' : flags.length ? 'review' : 'pass';
  return { verdict, flags };
}

// Checks every piece of copy a viewer will hear or read: each scene's voiceover and caption,
// the hook line and the CTA offer. The FDA disclaimer is left out on purpose: it has to say
// "treat, cure, or prevent". Each flag names the field it came from.
export function checkBriefCopy(brief) {
  const fields = [
    ['hook line', brief.hook_line],
    ['rewritten hook line', brief.rewritten_hook_line],
    ['CTA offer', brief.cta?.offer],
    ...brief.scenes.flatMap((s) => [[`scene ${s.index} voiceover`, s.vo], [`scene ${s.index} caption`, s.caption]]),
  ];
  const flags = [];
  for (const [field, text] of fields) {
    if (typeof text !== 'string' || !text) continue;
    for (const flag of checkClaims(text).flags) flags.push({ ...flag, field });
  }
  const verdict = flags.some((f) => f.severity === 'block') ? 'block' : flags.length ? 'review' : 'pass';
  return { verdict, flags };
}

export function describeFlags(flags) {
  return flags.map((f) => `${f.field ? `${f.field}: ` : ''}"${f.match}" (${f.rule.replaceAll('_', ' ')})`).join('; ');
}
