# Creative Ops Engine

**Turn a winning Meta ad into the next three creative briefs.**

Pick a proven ad in the log, click once, and get three ready-to-produce briefs. Each one says what it kept, what it changed and why: a new hook on the same body, the same hook in a new format, or the same script with a new face. The script, captions, image and video prompts, character tokens, Meta ad name and Remotion render manifest come with it.

![CR-0001 selected, with its three iteration briefs and their hypotheses](docs/iterations.png)

Around that one button sits the rest of the loop a DTC creative team needs to go from a few winning formats to six to ten repeatable ones:

1. **Format registry and brief generator.** Six ad formats (mini-drama, animated character explainer, UGC problem-solution, long-form VSL hook pack, founder proof, myth-buster) stored as fixed beats with timing, shots and voiceover templates. Pick a format, hook angle, hook line and lead character, and it writes the full brief: scene table, VO, captions, image and video prompts, a character bible with consistency tokens, the CTA and the supplement disclaimer.
2. **Slide-over inspector and render handoff.** Click any creative card to inspect its iterations, play the 9:16 storyboard at real timing, copy the structured Meta ad name, and download the Remotion `inputProps` file.
3. **Creative log and winner engine.** Every creative is logged with who made it, its ad name, its parent and its daily delivery data. Plain rules mark each one winner, weak-hook winner, fatigued, watch, learning, loser or not live.
4. **Claims check.** Every voiceover and caption is checked for disease claims, guarantees and copy that names the viewer's health (the Meta personal attributes rule), when a brief is generated and again when it is saved.

It runs with no API keys and no dependencies. The demo brand (Northfield Botanicals Milk Thistle) is fictional and the performance numbers are generated, so nothing here is a real company's data.

![Formats and briefs: a mini-drama brief with scene timing, voiceover and prompts](docs/briefs.png)

![Timeline and export: storyboard player, ad name and Remotion manifest](docs/timeline.png)

## Run it

Needs Node.js 20 or newer. Nothing to install.

```bash
npm start            # http://127.0.0.1:3456
npm test             # 88 tests, node:test
npm run reset        # restore the demo log
```

Open `http://127.0.0.1:3456` for the Library gallery, or switch to Studio and Learnings from the top bar.

### Live copy mode (optional)

The app does not read `.env`. Export the keys in the shell that starts the server:

```bash
export ANTHROPIC_API_KEY=...        # optional: ANTHROPIC_MODEL, default claude-sonnet-5-5
# or
export OPENAI_API_KEY=... OPENAI_MODEL=...
npm start
```

On Node 20.6 or newer, `node --env-file=.env server.js` also works. `.env.example` lists the names.

With a key set, the model rewrites VO and captions inside the format's fixed beats. Timing, cast, prompts and the ad name still come from the registry. The template copy is kept, and the brief shows a warning saying why, when:

- the API rejects the key, rate-limits the call, times out or cannot be reached,
- the answer was cut off (`max_tokens` or `length`) or the model refused,
- the output is not the expected JSON, has the wrong number of lines, or has an empty or over-long caption,
- any voiceover or caption fails the claims check.

Warnings shown in the browser are written by the app. Raw provider error bodies only go to the server log. If the model rewrites the opening line, the brief records it as `rewritten_hook_line`, so results stay tied to the words that actually ran. Lines that run past 2.5 words per second are kept with a pacing warning.

## How it fits together

```mermaid
flowchart LR
  subgraph Registry
    F[formats.js<br/>beats, timing, shots]
    P[product.js<br/>angles, hooks, character bible]
  end
  F --> G[generator.js<br/>brief, prompts, hook and lead swaps]
  P --> G
  G --> C[claims.js<br/>VO, captions, hook, offer]
  G -. optional .-> L[llm.js<br/>Anthropic or OpenAI rewrite]
  L --> C
  C --> S[(store.json<br/>creative log)]
  S --> M[manifest.js<br/>Remotion inputProps]
  CSV[Meta Ads Manager export<br/>Day breakdown CSV] --> I[csv.js<br/>validate, join by ad name]
  I --> S
  S --> V[metrics.js<br/>totals, verdict, learnings]
  V --> T[iterate.js<br/>hook swap, format port, creator swap]
  T --> G
```

The loop: **brief, name, ship, import results, judge, iterate.** The ad name is the join key. Every name follows `YYMMDD_FORMAT_ANGLE_H#_CREATOR_##s_RATIO_v#`, so a plain Ads Manager export can be matched back to the exact brief, cast and hook that made the ad, with no manual tagging.

## The rules

Verdicts are checked in this order on unrounded numbers (targets live in `src/metrics.js`):

| Verdict | Rule | Next action |
|---|---|---|
| not live | No delivery data. | Produce and launch. |
| learning | Spend under $90 (two CPAs). | Let it reach the floor. |
| fatigued | ROAS was at target in the first half of its run and fell 30% or more in the second. | Three fresh hooks on the same body. |
| winner | ROAS at least 1.8, CPA at most $45, thumbstop at least 25%. | Three iterations. Raise budget only while CPA holds. |
| winner, weak hook | Converts like a winner, but under 25% of viewers stop. | Three fresh hooks on the same body. |
| watch | ROAS within 25% of target. | Leave it running. |
| loser | Everything else. | Turn off and log the lesson. |

Thumbstop is 3-second plays over impressions. Hold is ThruPlays over 3-second plays. The learning tables count creatives winning now and creatives that won and have since fatigued in separate columns.

### Iterations

From a **winner** or **watch** creative, three tests that each change one variable:

- **Hook swap:** the parent's brief word for word, with only the opening line replaced. The new hook comes from the best-performing angle not yet run on this body. Every later beat, the cast, the prompts and any live-model copy stay exactly as they were.
- **Format port:** the same hook line moved into the best-performing format not yet tried with it, fronted by the same lead. If the only formats left need a different lead (the animated mascot cannot be ported to live action), the plan is labelled **Exploratory format transfer** and names both changes, because the result cannot be pinned on one of them.
- **Creator swap:** the parent's brief word for word, with a different lead. Only the cast, shot text and consistency tokens change. If no other lead is left, it tests the next hook line in the same angle instead.

From a **weak-hook winner** or a **fatigued** creative, the body is fine and the opener is the problem, so all three plans are hook swaps on the same body, spread across the best angles.

A combination of format, angle, hook and lead already in the log is never planned again. Angles and formats that spent past $500 without ever winning are skipped. Clicking twice returns the pending iterations instead of making three more. Once they launch, a second click plans a fresh round, and when a test has nothing untried left it says so instead of repeating an old one.

## Importing Meta results

In Ads Manager, export at ad level with the **Day** breakdown and these columns: Ad name, Amount spent, Impressions, 3-second video plays, ThruPlays, Purchases, Purchases conversion value. Import the CSV from the **Import CSV** button in the Library bar. `public/samples/meta-export-sample.csv` shows the shape.

- Rows replace the same creative and date, so a re-import changes nothing.
- A row is rejected with its reason, and never touches existing data, when its name is outside the convention or unknown, its date is not a real calendar date (`2026-13-41`), a number cell is malformed (`abc`, `1.2.3`), or the same ad name appears twice for one day (two ads sharing a name).
- Blank count cells are read as zero, which is how Meta exports them.
- If two columns could be the revenue column (say, Purchases conversion value and Website purchases conversion value), the import stops and names them instead of guessing.
- A briefed creative that gets data becomes live.

## The Remotion handoff

`GET /api/creatives/:id/manifest` returns a manifest for the person running the render, wrapped around one object, `inputProps`, which is exactly the file `remotion render --props` takes. The **Download Remotion props** button inside the creative drawer's Specs & Meta tab saves that object on its own. From a saved manifest:

```bash
jq '.inputProps' <ad-name>.manifest.json > props/<ad-name>.json
npx remotion render CreativeFromManifest out/<ad-name>.mp4 --props=props/<ad-name>.json
```

The `inputProps` contract:

```ts
type InputProps = {
  creative_id: string;            // "CR-0017"
  meta_name: string;              // ad name, also the output file name
  fps: number;                    // 30
  width: number;                  // 1080
  height: number;                 // 1920 for 9:16, 1350 for 4:5
  durationInFrames: number;       // seconds * fps
  cast_tokens: string[];          // ["CHR-MARA-01", "CHR-ROSA-01"]
  scenes: Array<{
    beat: string;                 // beat id from the format
    from: number;                 // start frame; scenes run back to back
    durationInFrames: number;
    clip: { prompt: string; src: string | null };  // src is set once the clip exists
    vo: string;                   // voiceover line
    caption: string;              // on-screen caption, at most 48 characters
  }>;
  captions: { position: 'lower-third'; max_chars: 48 };
  cta: { offer: string; url: string; disclaimer: string };
};
```

Size and length are inside `inputProps` so the composition can set them from props in `calculateMetadata`. One composition that maps each scene to its clip, burns in the caption and lays the VO under it can render every brief. That composition belongs in the editing project and is not part of this repo. The visual editor I use for final changes on Remotion compositions is public at [simple-chatgpt-claude-video-editor](https://github.com/adonis-cyril/simple-chatgpt-claude-video-editor).

## How this scales a creative team

- **Formats are data.** Format number seven is one object in `src/formats.js`, with beats, timing and leads. Every editor, agent and model then produces it the same way.
- **Characters stay consistent.** Every prompt carries the character's token, look, wardrobe, setting, seed and negatives, so the mini-drama mother looks like the same person across hooks and iterations.
- **Editors start from a brief, not a blank page.** The scene table, VO and prompts arrive ready, so the editor's time goes into the cut.
- **The log decides the next wave.** Iteration picks come from the learning tables, and each test changes one variable so the result means something.
- **Copy is checked before anything is made.** A test runs all 216 format, angle, hook and lead combinations through the claims rules and the 2.5 words-per-second pacing limit.

## Project layout

```
server.js            HTTP server, static UI, JSON API (no dependencies)
src/formats.js       the six formats
src/product.js       demo product, hook angles, character bible
src/generator.js     brief, scenes, prompts, ad name, hook and lead swaps, pacing
src/claims.js        supplement and Meta copy rules
src/naming.js        build and parse ad names
src/manifest.js      Remotion manifest and inputProps contract
src/metrics.js       totals, verdicts, learning tables
src/iterate.js       next-wave iteration planner
src/csv.js           Meta export import and validation
src/llm.js           optional model rewrite with validation
src/store.js         JSON file store, atomic writes, queued mutations
src/seed.js          16 demo creatives with 14 days of generated data
public/              Library gallery, slide-over drawer, Studio and Learnings UI
```

## Limits

- Single-user and local. The server binds to 127.0.0.1 and has no login. API requests must come to a local Host name; state-changing requests must send `Content-Type: application/json` and, if they carry an Origin, come from the app's own page. Reset asks for confirmation in the UI and needs `{"confirm":"reset"}` in the API.
- The store is one JSON file. Writes are atomic and queued inside one process; two server processes on the same file are not supported.
- Ad names are the join key. Two live ads with the same name are rejected on import; a production version should join on Meta ad IDs as well.
- The claims check is a first filter for an editor, not legal review.
- It does not call image or video models, upload to Meta or render video. It produces the briefs, prompts, names and manifests those steps take as input.

## License

MIT
