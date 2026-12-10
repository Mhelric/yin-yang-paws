# Yin & Yang Paws — *Whispering Bamboo Creek* (Polished One-Level Demo)

An ultra-lightweight (**20.8 KB gzipped**) 2D pixel-art online co-op expedition platformer for couples, engineered to run at a locked **60 FPS** online even on a **Samsung Galaxy J2 Pro** (`960×540` qHD, 1.5 GB RAM).

## Quick Start

```bash
# Run tests, strict typechecks, build the client, and launch the local Worker + Durable Object server:
pnpm test
pnpm typecheck
pnpm start:demo
```

Open **http://localhost:8787** in two tabs (or share across devices on LAN / deploy via `pnpm --filter @paws/worker deploy`).

## Controls

### Mobile / Touchscreen (`320×180` → `3×` Integer Fit on `960×540`)
- **Bottom-Left Arcade Pads:** `◀` / `▶` (supports smooth thumb-sliding)
- **Bottom-Right Arcade Pads:** `JUMP` and `GRAB` / `TOSS` (hold to preview dotted throw arc, release to throw!)
- **Top Couple Bar:** `HERE`, `CATCH`, `♥HUG` (hold next to partner to Purr-Hug & mend a cracked egg!), `!!` (Panic Meow), `♪` (Mute), `X` (Menu)

### Desktop Keyboard & Gamepad
- **Online Room Mode (1 Player per Device):**
  - Move: `A / D` or `◀ / ▶`
  - Jump: `W`, `▲`, `Space`, or `Z`
  - Grab / Hold-to-Aim / Throw: `E`, `F`, `J`, `X`, `Shift`, or `Enter`
  - Purr Hug: `Q`, `H`, or `C`
  - Emotes / World Pings: `1` (`LOOK`), `2` (`CATCH!`), `3` (`♥ PURR ♥`), `4` (`MEOW!!`)
- **Couch / Solo Demo Mode (2 Players on 1 Keyboard, or Solo with `Tab` Cat-Swap):**
  - **Black Cat (Yin):** `A / D` move, `W` or `Space` jump, `E` or `F` grab/throw, `Q` hug
  - **White Cat (Yang):** `◀ / ▶` move, `▲` or `/` jump, `Enter` or `.` or `Right Shift` grab/throw, `,` hug
  - **Solo Practice Swap:** Press `Tab` (or tap `YIN`/`YANG` on top bar) to switch active cat
