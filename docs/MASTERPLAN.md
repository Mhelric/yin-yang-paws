# Yin & Yang Paws — Demo Masterplan

### "The Long Way to the Moon Nest": one level, 20–30 minutes, built for two

> Status: **approved, revision 2.** Your answers below change parts of the original plan. Where this section disagrees with the rest of the document, **this section wins.**

## R2. Your answers and what changes

| You said | What it changes |
|---|---|
| **Two devices online, long-distance** | Online is the only player-facing mode. Same-screen couch mode stays as a hidden dev tool I use for testing (`?dev=1`); the couch camera and keyboard-sharing work from §3 are dropped. |
| **Phones: Galaxy J2 Pro (hers) and POCO X7 Pro (yours)** | **Touch-first.** Controls, menus and the HUD are designed for thumbs in landscape; keyboard and gamepad still work for testing. |
| **J2 Pro is a hard performance target, but never mentioned in the game** | All J2 text is removed from the game's screens (title footer and so on). It's kept only in the repo and README. The budget stays: 60 fps at 480×270 on a Snapdragon-425-class phone with 1.5 GB RAM. |
| **White cat = Jaijai, black cat = Melmel** | These names replace "Yang" and "Yin" everywhere in the game: lobby, HUD, prompts, awards. The title stays *Yin & Yang Paws*. |
| **Medium difficulty, not very frustrating** | One tuned difficulty with no assist toggle, so "Gentle Egg" is removed. Failures cost seconds, not minutes. Lanterns sit about every 60 s. Nothing depends on frame-perfect timing. |

### Changes this forces in the design

1. **Netcode moves from server snapshots to rollback.** Over long distance (often 100–250 ms round trip), the old model made catching your partner's throw feel wrong, because each phone saw the egg in a different place. The sim is deterministic integer math, so both phones can run the *same* simulation from the same inputs:
   - Your own cat responds instantly.
   - Your partner's inputs arrive a little late, and the game rewinds a few frames and re-simulates to fit them in.
   - Both phones agree on every catch, stack and plate.

   The Durable Object relays inputs. It also runs the confirmed simulation, which is used for reconnects and checked against checksums to catch any desync.
2. **Latency-tolerant puzzles.** "Jump together within ⅓ s" doors become **"both stand on far-apart pads together"** doors. Holding is easy over a laggy connection; hitting a precise moment isn't. The **yarn-ball chase is cut**, because a chase with touch controls and lag is frustrating. The caves get a calmer lantern-relay showpiece instead.
3. **Adaptive screen width.** The height is fixed at 270 logical pixels, and the width adapts from 432 to 600:
   - J2 Pro (16:9): 480×270, exactly 2× its screen.
   - POCO X7 Pro (20:9): 600×270. You get a wider view, not black bars, and it fills the curved screen around the camera cutout.
4. **Phone setup:** a "tap to play" fullscreen screen with a landscape lock, a rotate-your-phone notice in portrait, safe-area padding, no pull-to-refresh, vibration on catches, cracks and hugs (Android supports it), and a wake lock while playing.
5. **Voice-call friendly audio.** You'll probably be on a call while playing, so music defaults to a gentle volume, there are music and SFX sliders, and nothing is shrill.
6. **Phone-friendly audio engine.** Sound effects are rendered once into small buffers at startup, so playing one is cheap. Music uses at most 6 live voices.
7. **"Waiting for Jaijai/Melmel…"** shows if one phone is backgrounded or loses signal. The game pauses for both and resumes when they come back.
8. **Deploying is your call.** To play on your phones, the new build has to go out to Vercel (the game) and Cloudflare (the room server) together. I'll get it fully ready and tested, then ask you before deploying anything.

---

## Original plan (revision 1)

> I wrote this after reading every source file, running the tests (7/7 pass, typecheck clean), and playing the current build in the browser (couch mode).

---

## 0. TL;DR

The current demo is a solid technical base: a deterministic shared sim, a server-authoritative Cloudflare Durable Object, binary netcode, and good jump feel (coyote time, jump buffer). As a *game*, though, it's a 3–5 minute prototype:

- an 84-tile level with 4 tiny puzzles,
- one 6.7-second music loop,
- rectangle props and flat brown terrain,
- a camera that loses Player 2 in couch mode,
- an Esc key that throws away your progress.

The plan keeps the engine and rebuilds everything players actually see, hear and touch:

1. **A level roughly 6× longer (~480 tiles plus a vertical climb).** It has 6 themed zones, a prologue and a boss-style finale. Each zone teaches one new couple mechanic, then twists it, then combines it with earlier ones. The day turns into night as you go.
2. **Mechanics written for two people laughing together:**
   - Yin-only and Yang-only platforms
   - a pulley lift (one goes down so the other goes up)
   - seesaw launches
   - lily pads that sink under both cats
   - jump-together doors
   - an egg that lights up the dark
   - bubble respawn to your partner
   - boops
   - couple photo spots
   - a crow boss beaten by tossing your partner into temple bells
3. **An egg with feelings.** It has a face and reacts to everything: scared when you throw it, dizzy when you juggle it, sulky when you leave it alone.
4. **New art.** Bigger, expressive cats with about 20 animations, an auto-tiled terrain set, 3–4 layers of parallax per zone, real prop sprites, lighting and juice (screen shake, squash and stretch, hit-stop, dust).
5. **New audio.** A proper mixer, 8 procedural music tracks that crossfade by zone, synthesized meows and purrs, footsteps by surface, and stereo panning.
6. **New UI.**
   - an animated title screen
   - menus you can drive with keyboard and gamepad
   - a lobby where each player picks a cat
   - a pause menu (Esc no longer quits!)
   - context button prompts and a lowercase font
   - zone banners
   - a hatching cutscene plus a photo album and silly awards at the end
7. **Proof it works.** Each zone gets a scripted bot test that proves it can be solved. I'll also play-test couch and online (two tabs on the local Worker) at desktop and phone sizes.

---

## 1. Audit: what I found in the current build

### 1.1 Gameplay and level

| # | Finding | Impact |
|---|---|---|
| G1 | The level is **84 × 18 tiles (1344 px)**. A pure walk takes about 13 s. A first-time couple clears it in about 3–5 min. | Far from 20 min. |
| G2 | 4 puzzles, each solved in one move (toss the egg up, stand on the plate, ride the wind, stand together). No "twist" or combination beats. | Not much to talk about together. |
| G3 | **The partner steals passes.** The auto-catch assist grabs the egg for a partner standing next to the thrower on the very next tick (`physics.ts:941–966`, the partner's `throwCooldown` is 0). I reproduced this: a throw to the right was caught by the cat on the left. | Feels like a bug. |
| G4 | **Aiming and moving are the same input.** Holding left/right to aim also walks the cat, which can walk you off a ledge. There are only 3 throw angles. | Throwing feels clumsy. |
| G5 | When a cat without the egg touches thorns, it **teleports back to the checkpoint**, maybe screens away from the partner (`physics.ts:900–907`). | Confusing, and splits the couple up. |
| G6 | If the egg sits in water for about 1.8 s it **shatters**, which resets you to the checkpoint. | Feels unfair, not funny. |
| G7 | There's no idle personality, no boop, no expressions. Hug is the only "couple" verb. | Low charm per minute. |
| G8 | Signposts are two all-caps lines ("2 WEIGHTS OPEN GATE"). There's no real tutorial. | Hard to read, and you learn by failing. |

### 1.2 Camera and controls

| # | Finding |
|---|---|
| C1 | **Couch mode follows only the active cat** (`main.ts:340`). It leans toward the partner only within 180 px, so **Player 2 walks off-screen.** This breaks same-screen play. |
| C2 | **Esc instantly quits to the title and drops all progress** (`main.ts:277–283`). There is no pause menu. |
| C3 | **The title, keypad and victory screens only work by mouse or tap.** Keyboard and gamepad can't drive them. |
| C4 | The top-bar ♥HUG button fires a heart emote *and* the hug input at the same time (`input.ts:190, 204`). |
| C5 | The FPS counter shows to players whenever FPS is under 55. A hidden browser tab triggers it, so it showed "33FPS" during my test. |
| C6 | The touch HUD crowds 7 small pills into the top bar (13 px tall, about 39 real pixels on a phone). |
| C7 | There's no prompt for what each key does, no controls screen and no rebinding. Gamepad mapping exists but has no join/assign flow. |

### 1.3 Art and visuals

| # | Finding |
|---|---|
| V1 | The cats are 12×14 sprites with 8 frames and no blinking, squash, landing, throwing or expressions. They read as tiny at 320×180. |
| V2 | The terrain has no edge or corner tiles. Cliffs are big flat brown blocks with dots, and stone walls repeat one pattern. |
| V3 | The sky is one fixed 320×180 image with **no parallax**. The moon is pinned to the screen while the world scrolls. |
| V4 | Gates, plates, rafts and lanterns are drawn as plain `fillRect` boxes. Wind is a translucent rectangle with 1-px lines. |
| V5 | No juice: no screen shake, hit-stop, dust, shadows or anticipation frames. |
| V6 | The title screen is a dark panel over the sky, with 16-px cats and no logo art. |
| V7 | All text is a 5×7 uppercase font. Long lines like "THE STARLIGHT CHICK ADORES YOU BOTH ♥" are tiring to read. |

### 1.4 Audio

| # | Finding |
|---|---|
| A1 | The **only music is a 32-step, 6.7-second loop**. Over 20 minutes it would repeat about 180 times. |
| A2 | Music runs on `setInterval` at 210 ms, so timing jitters under load. |
| A3 | There's **no master bus**. Every sound plugs straight into the speakers, so stacked sounds can clip. There are no separate music and SFX volumes. |
| A4 | Every sound effect is a single sliding beep. The "meow" is a triangle wave from 310 to 510 Hz. There are no footsteps, landings, wind, purr texture or panning. |

### 1.5 Tech and netcode

| # | Finding |
|---|---|
| T1 | The snapshot packet has fixed fields: 1 raft, 2 gates, plate bitmask of 8 or fewer. Any new level content needs a generalized protocol. |
| T2 | The level terrain is baked into **one canvas the size of the whole level**. That's fine at 1344×288, but a 6× level would need about 20+ MB of RAM on a phone. It needs chunked baking. |
| T3 | The online partner cat is blended toward each 20 Hz snapshot (½ lerp) without an interpolation buffer, so it can look jittery. |
| T4 | Online has no lobby or ready step. The sim runs as soon as one player connects. "Restart" always means a full restart. |
| T5 | `.gitignore` lists `index.html` and `assets`. That's harmless now, but a trap for new files. |

**What's good and stays:** the deterministic integer sim, the shared sim package, the Durable Object authority, reconnect tokens, the binary protocol approach, coyote time and jump buffering, the moss-cushion idea, the 2-crack egg plus hug-to-mend, and the core couple verbs (carry, throw/catch, stack, toss partner, hug).

---

## 2. Design pillars

1. **You can't do it alone, and you'll want to talk about it.** Every puzzle needs both cats doing *different* things at the same time. Callouts like "Jump on 3!", "Catch!" and "No, MY left!" are the fun.
2. **Failure is funny, never punishing.** Cats splat like pancakes, bubble back to their partner, and the egg sulks. A full reset only happens when the egg shatters. A failed attempt sets you back about 30 s at most.
3. **One new idea at a time, then a twist, then a mix.** Each zone takes about 3–4 minutes: teach, test, twist, then a small showpiece.
4. **Something to look at every 30 seconds.** That could be a vista, a gag, a creature, a new sound or a time-of-day shift.
5. **Romantic without being cheesy.** Hugs, photo spots, a hatching ending, and a photo album of *your* moments.
6. **Runs smoothly on modest phones.** Hold 60 fps at the new resolution on a mid-range phone, with no big asset downloads (everything stays procedural or code-drawn).

---

## 3. Core changes to the "feel" layer

### 3.1 Resolution and camera
- **Logical resolution goes from 320×180 to 480×270.** You see 50% more world, which co-op throws and couch play need. It scales to exactly 4× on 1080p and 2× on 960×540, with fractional fit as a fallback.
- **Couch camera:** frames the midpoint of both cats, looks ahead in the direction of travel, and uses dead-zone smoothing. **The screen edges act as soft walls**, so a cat can't leave the frame and pushing at the edge nudges the camera. If the cats get stuck far apart vertically, a "Bubble to partner" prompt appears.
- **Online camera:** each player follows their own cat, with a lean toward the partner, an off-screen partner/egg arrow with distance, and look-ahead.
- **Juice:** screen shake (can be turned off), 3-frame hit-stop on a mid-air catch, camera punch-in during hugs and photos, and a zone-transition pan.

### 3.2 Controls
- **Aim is separate from movement.**
  - *Tap* grab while holding something: a quick toss forward.
  - *Hold* grab: the cat plants its feet and an arc preview appears. Up/down changes the angle (5 arcs, from a flat lob to straight up). Left/right flips direction. Release to throw.
  - *Down + grab*: set the egg down gently.
- **The pass-steal bug is fixed.** Auto-catch is off for the first 12 ticks after a throw. A manual catch (pressing grab) always works.
- **Boop:** tap Purr near your partner for a little headbutt (a nudge, a "mrrp!" and a boop counter). **Hold** Purr together for the hug.
- **Couch defaults:** these are shown on screen at the start and in the pause menu, and can be rebound in settings (*should*).

  | | P1 Yin (left side of the keyboard) | P2 Yang (right side) |
  |---|---|---|
  | Move | A / D | ← / → |
  | Jump | W or Space | ↑ |
  | Grab / throw | F | . or Numpad 1 |
  | Purr / boop | G | / or Numpad 2 |
  | Down | S | ↓ |

- **Gamepads:** in the lobby, press A on any pad to claim a cat. A = jump, X/B = grab/throw, Y/RB = purr/boop, stick or D-pad to move/aim, Start = pause. Pads can be plugged in mid-game.
- **Touch, redesigned:** a floating left-thumb joystick plus 3 large right-thumb buttons (Jump, Grab, Purr), one Emote button that opens a 4-way radial, and Pause. Nothing small goes in the top bar.
- **Menus** work with keyboard (arrows, Enter, Esc), gamepad (D-pad, A, B) and mouse/touch.

### 3.3 Movement tuning
- Slightly longer hang time at the top of a jump, faster falling, and stronger jump cut-off (snappier but forgiving).
- Squash on landing and stretch when jumping, done in the renderer only, so the sim isn't affected.
- **Pancake splat:** after a big fall, the cat goes flat for 0.4 s with a *splat* and a "mrrrp…". No damage.
- **Bubble respawn:** thorns, bottomless pits, or pressing Emote → "Bubble" put the cat in a floating bubble that drifts to the partner and pops when touched. If the bubbled cat was holding the egg, the egg cracks once instead of shattering.
- **The egg floats in water for 4 s, then a gentle splash puts it back on the nearest bank and cracks it once.** It no longer shatters in water. Shattering only happens from thorns, or from cracking an already-cracked egg.

---

## 4. The egg has feelings

The egg becomes a character, not a fragile box. It gets a small face that's easy to read from a distance:

| Situation | Egg reaction |
|---|---|
| Being carried | 😊 content, gentle bob |
| Thrown | 😱 eyes wide plus a "wheee"/"eep!" chirp, little sweat drops |
| Caught mid-air | 🤩 sparkle eyes, "NICE CATCH!", hit-stop |
| Thrown 3+ times in a row | 😵 dizzy spiral eyes, wobbles for 2 s |
| Left alone for 8+ s | 😒 sulks, then 🥺 hops toward the nearest cat |
| Cracked | 😢 teary, cracked shell, shivering. A hug fixes it with a heart burst |
| High up or near thorns | 😰 trembling |
| Hugged next to | 🥰 hearts |
| In darkness (Zone 5) | 💡 glows, lighting the area around it |

Everything above is client-side cosmetic driven from sim state (holder, velocity, timers), so it costs the netcode nothing. The one exception is "hops toward cat", which goes in the sim.

---

## 5. The level: "The Long Way to the Moon Nest"

The level is one continuous journey from **sunrise to moonrise** (about 480 tiles wide, plus a ~45-tile vertical tower). Lantern checkpoints sit roughly every 60–90 seconds of play.

```
 PROLOGUE   Z1 Sunrise     Z2 Koi       Z3 Yin-Yang    Z4 Breezy     Z5 Firefly     Z6 Moon Temple   FINALE
 (falling   Meadow         Creek        Bamboo Grove   Ravine        Caves          Ascent (vertical) Crow + Hatch
  star)     morning        late morn.   noon           golden hour   dusk→night     night             full moon
 ~1 min     ~3 min         ~3.5 min     ~4 min         ~4 min        ~4 min         ~3 min           ~3 min
```

**Estimated time for a first-time couple: about 23–28 min.** That counts failures, laughing and taking photos. A practiced speedrun would be about 8 min. I'll measure my own blind-ish run and per-zone bot-solve times, and add a dev-only overlay showing time per zone.

### Prologue: "A Star Falls" (~1 min, playable)
- Yin and Yang are napping on a hill at dawn (title screen scene). A shooting star crashes nearby, and it's an egg. A tiny cutscene shows a sky spirit (the moon) waving: *"bring it home to the Moon Nest!"* No walls of text, just pictograms in speech bubbles.
- **Teaches:** move and jump (a few hops). The cats say "?" and "!" when they find the egg.

### Zone 1: Sunrise Meadow (tutorial, ~3 min)
**New verbs:** carry, toss/catch, stack, boop, hug.
1. **Carry the egg.** Carrying makes the cat slower with a lower jump. A 3-tile ledge means you have to *toss it up* to your partner (a context prompt shows the hold-aim arc).
2. **Cat tower.** A 5-tile ledge needs a stack: one cat stands on the other's head to climb up, then kicks down a rope ladder so the partner (with the egg) can follow. The egg's reaction: *"well that was easy."*
3. **Partner toss.** Pick up your partner and launch them to a ledge with a hanging bell. Ringing it drops a bridge. (This sets up the finale.)
4. **Boop and hug tutorial**, done as a gag. A sad snail blocks the path. Hugging next to it makes it happy and it moves aside. The first boop gets a popup: *"BOOP! (×1)"*
5. **First crack.** A deliberately easy drop where the egg cracks, then the "Hug to mend" teaching moment.
- **Showpiece:** a rolling meadow descent with butterflies. **First photo spot** (a "Sunrise Bench").
- **Collectibles:** 3 golden fish per zone (optional, tracked per cat for bragging rights).

### Zone 2: Koi Creek (~3.5 min)
**New mechanics:** ferry raft (reworked), **sinking lily pads**, **pulley lift**, swimming.
1. **Ferry:** one cat holds the riverbank plate to run the raft while the other rides it with the egg. Then the rider holds the far plate so the first cat can cross. This is reworked from the current Act 2.
2. **Lily pads:** they float under one cat and *sink slowly under two cats or a cat with the egg*. You have to space out and pass the egg pad to pad: "You go first, I'll throw it!"
3. **Pulley lift (headline mechanic):** two wooden platforms on one rope. When one cat steps on the left one, it goes down and the right goes up. You have to coordinate: "Stay there!", "Now jump off!" There's a twist where the egg counts as weight.
4. **Koi jump gag:** a big friendly koi leaps across the creek. Riding its back is optional; it's a shortcut to a golden fish.
- **Showpiece:** a waterfall vista. Photo spot: "Koi Bridge."

### Zone 3: Yin-Yang Bamboo Grove (~4 min)
**New mechanic:** **color platforms.** Dark ink platforms are solid only for Yin (black cat). Pale paper platforms are solid only for Yang (white cat). The egg sits on both.
1. **Teach:** two side-by-side paths. Each cat takes "their" path while passing the egg across the gap.
2. **Twist:** a cat stacked on the other's head counts as the bottom cat's color, so "Ride me across!" works.
3. **Swap totems:** hit a yin-yang totem and **both cats swap places** (a puff of smoke and a sitcom "whoop"). Puzzles need swapping at the right moment, like after the egg is on your side.
4. **Mix:** color platforms plus a plate-held gate.
- **Showpiece:** walking through a sea of bamboo with sun shafts, panda statues and falling leaves. Photo spot: "Panda Shrine."

### Zone 4: Breezy Ravine (~4 min, golden hour)
**New mechanics:** **seesaw catapult**, crumbling planks, **wind updrafts** (reworked).
1. **Seesaw:** one cat stands on the low end, the partner jumps on the high end and the first cat goes flying. The egg can be launched the same way (it lands on a moss cushion). Expect lots of laughing at mistimed launches.
2. **Wind relay:** toss the egg into an updraft, and the partner rides the next updraft up to catch it. It's the old Act 3, now with a readable gust animation and a wind sound.
3. **Crumbling bamboo planks:** they shake for 0.6 s and then fall. Carrying the egg makes them crumble faster, so the cat without the egg has to scout ahead.
4. **Mix:** seesaw, then a wind column, then a mid-air catch over a ravine (with a safety net of moss far below for the egg; a fall costs 20 s, not a full reset).
- **Showpiece:** golden-hour clouds, kites, distant temple silhouette. Photo spot: "Sunset Cliff."

### Zone 5: Firefly Caves (~4 min, dusk to night)
**New mechanics:** **darkness plus the egg as a light source**, **jump-together doors**, a comedic **chase**.
1. **Dark tunnels:** you can only see around the glowing egg (and faintly around each cat). Whoever holds the egg is the "flashlight". Throwing it lights up the arc, which looks pretty.
2. **Lantern lighting:** bring the egg next to stone lanterns to light them permanently. They act as mini-checkpoints and make areas brighter.
3. **Jump-together doors:** two pressure pads light up. Both cats must jump within ⅓ s of each other. A "3… 2… 1…" emote helps. Getting it wrong makes a sad trombone.
4. **The Big Yarn Ball chase (funny showpiece):** a giant runaway ball of yarn (nobody knows why it's in a cave) rolls after you down a slope. You run, pass the egg, and do one forced stack-jump. Getting caught tangles both cats into a yarn burrito (a comedic animation) and restarts the chase from its start, about 25 s back.
- Exit to the moonlit outdoors. Photo spot: "Firefly Pond."

### Zone 6: Moon Temple Ascent (vertical, ~3 min)
**Mix of everything:** a vertical climb up the temple tower using stack, partner toss, pulley, color platforms and wind. The camera switches to vertical framing. There are **no thorns at the bottom; falling only takes you back to the last floor's lantern.**
- Each floor is one compact "combination puzzle" (4 floors).
- Flavor: temple cats (NPCs) cheer from windows, and a gong rings when a floor is cleared.

### Finale: Sir Caws-a-Lot and the Hatching (~3 min)
- **Boss-lite:** a big, round, very vain crow lands on the rooftop and wants the shiny egg. It telegraphs (a shadow plus a "CAW!" icon), then **dives at whoever holds the egg**. Pass the egg to dodge.
- **To win:** ring the **3 temple bells**, which are only reachable by **tossing your partner** while the other holds the egg. Each ring stuns the crow (stars spin around its head) and removes a tail feather. After 3 bells it gets offended and flies off, dropping a golden fish as an apology.
- If the crow snatches the egg, it carries it in a slow circle, and either cat can jump-bonk it to make it drop the egg (no reset). It's meant to be funny, not frustrating.
- **Moon Nest:** both cats bring the egg to the nest and **hug**, which starts the hatching cutscene. The egg wobbles, cracks, light bursts, and a **star-chick** pops out, sneezes sparkles and picks its parents (both cats). Then a 3-option **name picker** (silly names, or type a custom one if you want).

### End screen: "Our Journey" album
- **A photo album of the 6 couple photos** you took at photo spots (real captures of your screen, in polaroid frames with dates and captions). You can save them as PNGs.
- **Silly awards:** "Most Boops: Yang (41)", "Butterpaws Award (most drops)", "Hug Champion", "Fish Hoarder", "Pancake Count".
- **Stats:** time, mid-air catches, hugs, cracks mended, bubbles. Then Play Again or Title.

---

## 6. Art direction

- **Palette:** one curated ~40-color palette. The zones shift hue and temperature (morning greens, teal noon, amber golden hour, violet dusk, indigo night), and night uses palette swaps instead of extra assets.
- **Cats (rebuilt):** about 24×24 cells with a ~16×16 body, readable silhouettes, Yin (black, amber eyes, a tiny red scarf) and Yang (white, blue eyes, a tiny teal scarf). The scarves keep them distinct even when overlapping. About 20 animations:
  - idle with blink and tail sway
  - loaf, then sleep (zZz) after 8 s idle
  - groom
  - run (6 frames), jump up, apex, fall
  - land squash and pancake splat
  - carry idle, carry walk, aim crouch, throw follow-through
  - hug, boop, swim, bubble, dizzy, victory dance
- **Egg and chick:** a 14×16 egg with 8 expressions plus crack stages, and a 6-frame hatch sequence.
- **Terrain:** an auto-tiled set (edges, corners, inner corners, slopes rendered as steps) for grass, earth, stone, temple brick and cave rock. Decor overlays include flowers, tufts, roots, mushrooms, moss and vines. Grass sways and bends as cats pass (cosmetic).
- **Parallax:** 3–4 layers per zone (sky gradient with sun or moon moving across the level, far mountains, mid bamboo, near mist and foreground silhouettes), plus clouds, sakura petals, fireflies and koi.
- **Props as real sprites:** stone pressure plates with rune glow, sliding temple doors, raft, lily pads, pulley with rope, seesaw, crumble planks, color platforms (ink vs paper texture), swap totems, bells, lanterns, photo benches, golden fish, yarn ball, crow, snail and koi.
- **Light and FX:** additive glow sprites, a low-resolution darkness layer for the caves (cheap), landing dust, footstep puffs, splash rings, wind streaks, hearts and stars, and blob shadows under cats and the egg.
- **Font:** a new 5×7 pixel font **with lowercase**, plus a bold 2× display face for titles and zone banners. UI text goes to sentence case.

All art stays **code-drawn or pixel-grid-encoded**: no external image files and no licensing questions.

---

## 7. Audio direction

- **Mixer:** master gain → compressor/limiter → speakers, with separate **Music** and **SFX** buses and volume sliders in settings. Sounds are stereo-panned by their position on screen.
- **Music:** a sample-accurate lookahead scheduler (no more `setInterval` jitter). **8 compact procedural tracks**, each 1–2 minutes before looping, with melody, counter-melody, bass, soft percussion and pad, in pentatonic/East-Asian-flavored modes:
  - Title, then Meadow, Creek, Grove, Ravine, Caves, Temple, Crow, Hatching/End.
  - Tracks crossfade at zone borders, and layers build as you progress through a zone.
- **SFX (all synthesized):**
  - Cats: formant-filtered **meows** that differ per cat (Yin lower, Yang higher), **purr** (amplitude-modulated low noise) during hugs, "mrrp" boops, pancake splat, bubble pop, swim paddles.
  - Movement: **footsteps by surface** (grass, stone, wood/bamboo, water), landing thuds by fall height.
  - Egg: throw whoosh, catch sparkle, crack, mend chime, egg chirps per emotion.
  - World: wind loop near updrafts, pulley creak, seesaw *boing*, lily pad *bloop*, crumble *crk*, door rumble, bells, crow caws, yarn rumble, lantern *fwoomp*, camera shutter, UI ticks.
- A short **silence plus a sting** on zone banners, and a ducking effect when the egg cracks.

---

## 8. UI and UX

- **Title:** an animated parallax dawn scene with the cats sitting on a hill, a hand-pixeled logo, and the menu:
  - **Play Together (Same Screen)**
  - **Play Online (Two Devices)**
  - **Settings**
  - **Controls**
- **Lobby (both modes):** each player presses Jump to claim a cat (or swaps). There's a "Ready?" step, and the online room code and invite link are shown big. The game starts only when both are ready.
- **HUD (minimal):**
  - egg status as a tiny egg icon (cracks shown)
  - lantern progress
  - fish counter per cat (tiny)
  - zone banner when entering a zone
  - room status pill (online)

  Nothing else stays on screen.
- **Context prompts:** keycap or button icons float above the cat ("[F] grab", "hold [F] aim") the first few times each action makes sense, then disappear once you've learned it (tracked per player).
- **Signposts become pictogram comics** (a 2–3 panel icon strip with one short line of text).
- **Pause menu (Esc/Start):**
  - Resume
  - Restart from lantern
  - Controls
  - Settings
  - Quit to title (asks to confirm)

  Online, the game keeps running and shows a "Partner paused" badge.
- **Settings:**
  - music and SFX volume
  - screen shake on/off
  - **Gentle Egg** assist (the egg never shatters; great if one of you is new to platformers)
  - touch controls on/off
  - show controls hints

  Settings are saved in localStorage.
- **Save/continue:** local progress (lantern) is saved, so "Continue" appears on the title screen. Online progress is already saved by the Durable Object.

---

## 9. Netcode and tech architecture

- **The sim stays deterministic and shared.** It gets new entity systems, each with unit tests:
  - generalized moving platforms (raft, pulley, lifts)
  - weight-sinking pads
  - color-solid platforms
  - crumble planks
  - seesaws
  - swap totems
  - bells
  - jump-sync pads
  - lanterns
  - bubbles
  - egg mood timers
  - crow AI
  - yarn ball
  - photo spots
  - golden fish
  - boops
- **Level authoring moves from hand-written `setTile` calls to ASCII zone maps.** Each zone is a readable text grid with a legend, plus a small entity table for links (which plate drives which door, and so on). It's compiled into `LevelDef` at load. A **level validator test** checks for missing links, spawns inside walls and unreachable checkpoints.
- **Protocol v2:** a variable-length snapshot with entity arrays, delta-friendly ordering and a version byte (about 150–250 bytes at 20 Hz, which is fine). A version mismatch shows a friendly "please refresh".
- **Smoother online:** an interpolation buffer of about 100 ms for the partner cat and world props. The local cat keeps prediction plus soft correction.
- **Lobby, ready, pause and "restart from lantern" messages** added to the protocol and the Durable Object.
- **Rendering:** terrain baked in **512 px chunks on demand** with a small cache (low RAM on phones), pre-rendered text and HUD, and object culling. The budget is 60 fps at 480×270 on a mid-range phone.
- **Bundle:** stays small. Target under 150 KB gzipped (up from 20.8 KB, which is fine since there are still no asset downloads).
- **Housekeeping:** fix `.gitignore`, move the FPS meter behind a debug key (`F3`), update the README controls.

---

## 10. Verification plan ("make sure it's really good")

1. **Unit tests** for every new mechanic, with deterministic sim tests (like the existing 7).
2. **Solvability bots:** for every zone, a scripted input sequence starting from that zone's lantern must reach the next lantern in the headless sim, with the egg intact. This *proves* the whole level can be finished, and it runs in `pnpm test`.
3. **Level validator:** all links resolve, no spawns inside walls, every gate has a driver, checkpoints are on solid ground.
4. **Browser play-tests (by me, in the in-app browser):**
   - couch mode, full playthrough with both cats via scripted keys and manual stepping, with screenshots at every zone
   - **online mode** with two tabs against the local Worker and Durable Object (`wrangler dev`): lobby, sync, disconnect/reconnect, restart
   - phone layout (375×812 and 960×540 emulation) to check touch controls
   - fps check and a console free of errors
5. **Timing check:** a dev overlay logs time per zone. I'll compare against the 20–30 min target and tune puzzle density.
6. **Deploy check:** `pnpm build` passes with the Vercel config untouched in behavior, and the production WebSocket origin still resolves.

What I *can't* fully verify: how fun it is for two real people. The bot and my play-through prove the level works and get timing roughly right. You two are the real test, so I'll leave a short "what to tell me after you play" checklist.

---

## 11. Execution phases

Each phase ends with tests green, a typecheck, and a browser check. I'll commit on a feature branch (`feat/masterplan-demo`) phase by phase. I won't push or merge without asking.

| Phase | Scope | Done when |
|---|---|---|
| **P1 Foundations** | 480×270 switch, chunked terrain renderer, protocol v2, ASCII level compiler plus validator, pause menu shell, keyboard/gamepad menu navigation, couch camera with edge walls, FPS meter behind F3 | The current level runs on the new pipeline in couch and online with no regressions, and all tests pass |
| **P2 Controls and feel** | Aim rework, pass-steal fix, boop, gentle drop, pancake, bubble respawn, water-egg rule, jump tuning, squash and stretch, hit-stop, shake | It feels great in a sandbox test room, and the unit tests pass |
| **P3 New mechanics in the sim** | All entity systems from §9, each with tests | Each mechanic has a test plus a sandbox demo |
| **P4 Art pass** | Palette, new cats and egg/chick, auto-tiles, parallax for each zone, prop sprites, FX, lighting, new font | Screenshots of each zone look cohesive and every sprite reads clearly |
| **P5 Level build** | Prologue, Z1–Z6, finale, with checkpoints, collectibles and photo spots | Solvability bots pass for every zone, and timing is in the 20–30 min range |
| **P6 Audio** | Mixer, scheduler, 8 tracks, full SFX list, panning, volume settings | Each zone has its own music, and nothing clips with everything playing at once |
| **P7 UI/UX** | Title, lobby, HUD, prompts, pictogram signs, settings, save/continue, cutscenes, album and awards | You can get from title to end screen in both modes without a mouse |
| **P8 Online hardening** | Interpolation, lobby/ready, pause badge, restart-from-lantern, reconnect | A two-tab full playthrough on local `wrangler dev` with no desync |
| **P9 Polish and QA** | Full playthroughs, bug sweep, phone checks, perf, README update | Everything in §10 is checked off |

### Scope tiers (honesty clause)

- **Must:** everything in P1–P3 and P5, the cats/egg/terrain/parallax art, the mixer plus per-zone music and the core SFX, pause/lobby/title/HUD/prompts, the photo album, solvability tests.
- **Should:** the yarn chase, the crow boss's snatch-and-bonk behavior, the koi ride, NPC cheer cats, key rebinding, the custom chick name.
- **Could:** extra idle animations, grass bending, PNG album export, a speedrun timer mode.

If something on the Should or Could list threatens quality or stability, I'll cut it and tell you, rather than ship it half-done.

---

## 12. Questions (answered, see R2 at the top)

1. How you'll play: **two devices online (long-distance).**
2. Devices: **Galaxy J2 Pro and POCO X7 Pro phones.**
3. Names: **Jaijai (white cat) and Melmel (black cat).**
4. Difficulty: **medium only, not very frustrating.**
5. J2 Pro: **hard requirement, but never mentioned in the game.**
