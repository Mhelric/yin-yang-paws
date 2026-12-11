# Yin & Yang Paws

A cozy pixel-art online co-op platformer for two. Jaijai (the white cat) and
Melmel (the black cat) carry a fragile star egg home through seven chapters:
Sunrise Meadow, Koi Creek, Bamboo Grove, Breezy Ravine, Firefly Caves, Moon
Temple and the Moon Nest. It takes roughly 20–30 minutes, at medium difficulty
with no harsh punishments.

## Quick start

```bash
pnpm install
pnpm test          # sim + netcode tests (vitest)
pnpm typecheck
pnpm start:demo    # build the client, then run the Worker + Durable Object locally
```

Open http://localhost:8787 on two devices on the same network, or in two tabs.
One player taps **create a room** and shares the 4-letter code. The other taps
**join a room** and types it in.

### Development

```bash
pnpm dev:worker    # wrangler dev on :8787
pnpm dev:client    # vite on :5173 (proxies /ws to the worker)
```

| Dev URL | What it shows |
| --- | --- |
| `/?dev=1&couch=1&cp=N` | Two players on one keyboard, starting at checkpoint N (0–19) |
| `/split.html` | Two online clients stacked in one page that auto-join the same room |
| `/art.html` | Preview of the sprite atlases and decor |

## Controls

| Action | Phone | Keyboard |
| --- | --- | --- |
| Move | left thumb anywhere | A / D or arrows |
| Jump | ▲ button | W, Space, K |
| Grab / throw | grab (hold to aim, release to throw) | J, F, Shift |
| Purr | ♥ (tap to boop, hold next to your partner to hug and mend the egg) | L, G, Q |
| Float to partner | bubble button | B |
| Emotes | ! button | 1–6 |
| Pause | II | Esc / P |

## How it works

- **packages/sim**: a deterministic integer simulation (60 Hz) for the level,
  physics and puzzles. It also holds the rollback session and the
  server-side authority simulation.
- **apps/worker**: a Cloudflare Durable Object, one per room. It relays
  inputs, runs the authority sim to send checksums and resync snapshots, and
  saves the last checkpoint so a room can be resumed later.
- **apps/client**: a Vite + Canvas 2D client. It handles rendering
  (pre-baked terrain chunks, parallax, particles), procedural SFX and music,
  touch and keyboard input, and the UI.

Netcode is rollback with a 2-frame input delay and up to 14 frames of
rollback. If a client desyncs or reconnects, it reloads the authoritative
state and re-sends its own already-played inputs, so the other player keeps
going without a hitch.

## Performance target

The hard requirement is a steady 60 FPS on a Samsung Galaxy J2 Pro
(low-end Android, 1.5 GB RAM) playing against a mid-range phone over the
internet. Here is how the client meets it:

- Rendering is at a low logical resolution (270 px tall) and scaled up.
- Terrain is baked into cached chunks.
- Cave darkness uses a ¼-resolution light layer.
- SFX are pre-rendered at 22 kHz.
- No allocations happen in the hot loop.
- The bundle is about 66 KB gzipped.

## Deploy

- **Client**: Vercel (see `vercel.json`).
- **Worker**: `pnpm --filter @paws/worker deploy`.
- If the WebSocket origin differs from the default, set `VITE_WS_ORIGIN`
  when building the client.
