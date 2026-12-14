// Remotion render manifest: the handoff from a saved brief to the editing project.
//
// The manifest wraps one object, `inputProps`, which is the exact file `remotion render
// --props` takes. Everything else in the manifest (composition id, size, frame count,
// commands) is there for the person running the render. The contract for inputProps:
//
//   creative_id       string   log id, e.g. "CR-0017"
//   meta_name         string   ad name, also the output file name
//   fps, width, height, durationInFrames
//                     numbers  so the composition can set its size in calculateMetadata
//   cast_tokens       string[] consistency tokens of everyone in the brief
//   scenes[]          one per beat, back to back:
//     beat            string   beat id from the format
//     from            number   start frame
//     durationInFrames number   length in frames
//     clip            { prompt: string, src: string | null }  src is filled in once the clip exists
//     vo              string   voiceover line
//     caption         string   on-screen caption, at most 48 characters
//   captions          { position: "lower-third", max_chars: 48 }
//   cta               { offer, url, disclaimer }
//
// The composition itself (CreativeFromManifest) lives in the editing project, not here.

const FPS = 30;
const sizes = { '9x16': [1080, 1920], '4x5': [1080, 1350], '1x1': [1080, 1080] };

export function buildManifest(creative) {
  const brief = creative.brief;
  const size = sizes[brief.ratio];
  if (!size) {
    throw new Error(`No render size for ratio "${brief.ratio}" on ${creative.id}. Add it to sizes in manifest.js.`);
  }
  const [width, height] = size;
  const durationInFrames = brief.seconds * FPS;
  const scenes = brief.scenes.map((scene) => ({
    beat: scene.beat,
    from: scene.start * FPS,
    durationInFrames: scene.seconds * FPS,
    clip: { prompt: scene.visual_prompt, src: null },
    vo: scene.vo,
    caption: scene.caption,
  }));
  const propsFile = `props/${creative.meta_name}.json`;
  return {
    composition: 'CreativeFromManifest',
    fps: FPS,
    width,
    height,
    durationInFrames,
    props_file: propsFile,
    extract_command: `jq '.inputProps' ${creative.meta_name}.manifest.json > ${propsFile}`,
    render_command: `npx remotion render CreativeFromManifest out/${creative.meta_name}.mp4 --props=${propsFile}`,
    inputProps: {
      creative_id: creative.id,
      meta_name: creative.meta_name,
      fps: FPS,
      width,
      height,
      durationInFrames,
      cast_tokens: brief.cast.map((c) => c.token),
      scenes,
      captions: { position: 'lower-third', max_chars: 48 },
      cta: brief.cta,
    },
  };
}
