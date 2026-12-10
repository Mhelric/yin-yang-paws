import {
  SIM_HZ,
  SUB,
  VIEW_H,
  VIEW_W,
  buildDemoLevel,
  createWorldState,
  stepWorld,
} from "@paws/sim";
import { SoundEngine } from "./audio";
import { InputController } from "./input";
import { OnlineRoomClient, type WorldPingMarker } from "./net";
import { ParticlePool } from "./particles";
import {
  GameRenderer,
  KEYPAD_CHARS,
  TITLE_BUTTONS,
  type ScreenMode,
} from "./renderer";
import { bakeAllAssets } from "./sprites";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(): string {
  const arr = new Uint8Array(4);
  crypto.getRandomValues(arr);
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += ROOM_ALPHABET[arr[i] % ROOM_ALPHABET.length];
  }
  return code;
}

function bootstrap(): void {
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
  // alpha: false + desynchronized: true minimizes compositor cost on Galaxy J2 Pro
  const ctx =
    (canvas.getContext("2d", {
      alpha: false,
      desynchronized: true,
    }) as CanvasRenderingContext2D | null) ?? canvas.getContext("2d")!;

  // Responsive crisp pixel scaling (exact 3x integer on J2 Pro 960x540!)
  const resizeCanvas = (): void => {
    const ww = window.innerWidth;
    const wh = window.innerHeight;
    const scale = Math.min(ww / VIEW_W, wh / VIEW_H);
    // Prefer exact integer scaling when within 8% of full screen, else crisp aspect fit
    const intScale = Math.floor(scale);
    const chosen =
      intScale >= 1 && (intScale * VIEW_W) / ww >= 0.9 ? intScale : scale;
    canvas.style.width = `${Math.floor(VIEW_W * chosen)}px`;
    canvas.style.height = `${Math.floor(VIEW_H * chosen)}px`;
  };
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  const level = buildDemoLevel();
  const assets = bakeAllAssets(level);
  const sound = new SoundEngine();
  const input = new InputController(canvas);
  const particles = new ParticlePool();
  const renderer = new GameRenderer(ctx, assets, level);
  const net = new OnlineRoomClient(level);

  let world = createWorldState(level);
  let screenMode: ScreenMode = "title";
  let isOnline = false;
  let localActiveSlot: 0 | 1 = 0;
  let keypadCode = "";
  let statusBanner = "";
  let copiedToastTicks = 0;

  const pings: WorldPingMarker[] = [];
  for (let i = 0; i < 6; i++) {
    pings.push({
      active: false,
      slot: 0,
      emoteId: 0,
      worldPxX: 0,
      worldPxY: 0,
      timer: 0,
    });
  }
  let pingCursor = 0;

  const addPingMarker = (
    slot: number,
    emoteId: number,
    worldPxX: number,
    worldPxY: number,
  ): void => {
    const m = pings[pingCursor];
    pingCursor = (pingCursor + 1) % pings.length;
    m.active = true;
    m.slot = slot;
    m.emoteId = emoteId;
    m.worldPxX = worldPxX;
    m.worldPxY = worldPxY;
    m.timer = 110;
    sound.playEmoteChirp(slot, emoteId);
  };

  net.onAuthoritativeEvents = (events, authState) => {
    sound.playEvents(events);
    particles.emitFromEvents(authState, level, events);
  };

  net.onPingReceived = (ping) => {
    addPingMarker(ping.slot, ping.emoteId, ping.worldPxX, ping.worldPxY);
  };

  const copyRoomInviteLink = (code: string): void => {
    const inviteUrl = `${window.location.origin}/?room=${code}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      void navigator.clipboard.writeText(inviteUrl).catch(() => {});
    }
    copiedToastTicks = 150;
  };

  const startLocalDemo = (): void => {
    net.disconnect();
    isOnline = false;
    world = createWorldState(level);
    localActiveSlot = 0;
    screenMode = "playing";
    renderer.updateCamera(world, localActiveSlot, true);
    window.history.replaceState({}, "", "/");
  };

  const startOnlineRoom = (code: string, autoCopyInvite: boolean): void => {
    const clean = code.toUpperCase().trim();
    if (clean.length !== 4) return;
    isOnline = true;
    world = createWorldState(level);
    screenMode = "playing";
    net.connect(clean);
    renderer.updateCamera(world, 0, true);
    window.history.replaceState({}, "", `/?room=${clean}`);
    if (autoCopyInvite) {
      copyRoomInviteLink(clean);
    }
  };

  // Handle all In-Canvas Menu, Keypad, Room-Copy & Victory Taps
  input.setCallbacks(
    (lx, ly) => {
      if (screenMode === "title") {
        for (let i = 0; i < TITLE_BUTTONS.length; i++) {
          const b = TITLE_BUTTONS[i];
          if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) {
            if (b.id === "create_online") {
              startOnlineRoom(generateRoomCode(), true);
            } else if (b.id === "open_join") {
              keypadCode = "";
              net.errorMsg = "";
              screenMode = "join_keypad";
            } else if (b.id === "play_local") {
              startLocalDemo();
            }
            return;
          }
        }
      } else if (screenMode === "join_keypad") {
        // 8x4 Keypad Grid
        for (let i = 0; i < KEYPAD_CHARS.length; i++) {
          const col = i % 8;
          const row = (i / 8) | 0;
          const kx = 32 + col * 32;
          const ky = 58 + row * 19;
          if (lx >= kx && lx <= kx + 29 && ly >= ky && ly <= ky + 17) {
            if (keypadCode.length < 4) {
              keypadCode += KEYPAD_CHARS[i];
            }
            return;
          }
        }
        // BACK
        if (lx >= 32 && lx <= 100 && ly >= 140 && ly <= 160) {
          screenMode = "title";
          return;
        }
        // DEL
        if (lx >= 108 && lx <= 176 && ly >= 140 && ly <= 160) {
          keypadCode = keypadCode.slice(0, -1);
          return;
        }
        // JOIN ROOM
        if (lx >= 184 && lx <= 288 && ly >= 140 && ly <= 160) {
          if (keypadCode.length === 4) {
            startOnlineRoom(keypadCode, false);
          }
          return;
        }
      } else if (screenMode === "playing") {
        // Tap Online Room Code badge or Invite Banner to copy link!
        if (
          isOnline &&
          ((lx >= 218 && lx <= 280 && ly >= 2 && ly <= 17) ||
            ((net.connectedMask & 3) !== 3 && lx >= 44 && lx <= 276 && ly >= 22 && ly <= 45))
        ) {
          copyRoomInviteLink(net.roomCode);
          return;
        }

        // Victory Screen Buttons
        if (world.completed) {
          if (lx >= 54 && lx <= 156 && ly >= 122 && ly <= 144) {
            if (isOnline) {
              net.sendRestart(true);
            } else {
              world = createWorldState(level);
            }
            return;
          }
          if (lx >= 164 && lx <= 266 && ly >= 122 && ly <= 144) {
            net.disconnect();
            isOnline = false;
            screenMode = "title";
            window.history.replaceState({}, "", "/");
            return;
          }
        }
      }
    },
    () => sound.unlock(),
  );

  // Also allow physical keyboard typing on the Join Keypad screen!
  window.addEventListener("keydown", (e) => {
    if (screenMode !== "join_keypad") return;
    if (e.key === "Backspace") {
      keypadCode = keypadCode.slice(0, -1);
    } else if (e.key === "Escape") {
      screenMode = "title";
    } else if (e.key === "Enter" && keypadCode.length === 4) {
      startOnlineRoom(keypadCode, false);
    } else if (e.key.length === 1) {
      const up = e.key.toUpperCase();
      if (KEYPAD_CHARS.includes(up) && keypadCode.length < 4) {
        keypadCode += up;
      }
    }
  });

  // Auto-Join if Partner opened a shared Invite URL (?room=ABCD)
  const urlRoom = new URLSearchParams(window.location.search).get("room");
  if (urlRoom && urlRoom.trim().length === 4) {
    startOnlineRoom(urlRoom.trim(), false);
  }

  // Fixed 60 Hz Simulation Accumulator Loop
  const STEP_MS = 1000 / SIM_HZ;
  let lastTime = performance.now();
  let accumulator = 0;
  let animTick = 0;

  let fpsFrames = 0;
  let fpsTimer = lastTime;
  let currentFps = 60;

  const frame = (now: number): void => {
    const dt = Math.min(100, now - lastTime);
    lastTime = now;
    accumulator += dt;

    fpsFrames++;
    if (now - fpsTimer >= 1000) {
      currentFps = fpsFrames;
      fpsFrames = 0;
      fpsTimer = now;
    }

    if (input.consumeMuteRequested()) {
      sound.toggleMute();
    }
    if (input.consumeMenuRequested() && screenMode === "playing") {
      net.disconnect();
      isOnline = false;
      statusBanner = net.errorMsg;
      screenMode = "title";
      window.history.replaceState({}, "", "/");
    }

    while (accumulator >= STEP_MS) {
      accumulator -= STEP_MS;
      animTick++;
      if (copiedToastTicks > 0) copiedToastTicks--;

      if (screenMode === "playing") {
        if (isOnline && net.errorMsg && !net.isConnected && !net.isConnecting) {
          statusBanner = net.errorMsg;
          isOnline = false;
          screenMode = "title";
          break;
        }

        const focusSlot = isOnline ? net.mySlot : localActiveSlot;
        const emote = input.consumePendingEmote();
        if (emote !== 0) {
          const myCat = world.cats[focusSlot];
          const px = Math.round(myCat.x / SUB) + 6;
          const py = Math.round(myCat.y / SUB);
          if (isOnline && net.isConnected) {
            net.sendPing(emote, px, py);
          } else {
            addPingMarker(focusSlot, emote, px, py);
          }
        }

        if (!isOnline && input.consumeSwapRequested()) {
          localActiveSlot = localActiveSlot === 0 ? 1 : 0;
        } else {
          input.consumeSwapRequested();
        }

        if (isOnline) {
          const myBtns = input.sampleSinglePlayerButtons();
          net.sendInput(myBtns, 0);
          const p0 = net.mySlot === 0 ? myBtns : world.cats[0].prevButtons;
          const p1 = net.mySlot === 1 ? myBtns : world.cats[1].prevButtons;
          stepWorld(world, level, p0, p1);
          // Local feedback for own jump immediately; server reconciles rest
          net.applyReconciliation(world);
        } else {
          const [b0, b1] = input.sampleLocalCoopButtons(localActiveSlot);
          stepWorld(world, level, b0, b1);
          sound.playEvents(world.events);
          particles.emitFromEvents(world, level, world.events);
        }

        particles.step(world);
        for (let i = 0; i < pings.length; i++) {
          if (pings[i].active) {
            pings[i].timer--;
            if (pings[i].timer <= 0) pings[i].active = false;
          }
        }

        renderer.updateCamera(world, isOnline ? net.mySlot : localActiveSlot, false);
      }
    }

    // Render Pass
    if (screenMode === "title") {
      renderer.renderTitleScreen(animTick, statusBanner);
    } else if (screenMode === "join_keypad") {
      renderer.renderJoinKeypad(keypadCode, net.errorMsg);
    } else {
      renderer.renderGameplay(
        world,
        isOnline ? net.mySlot : localActiveSlot,
        isOnline,
        net.roomCode,
        net.connectedMask,
        input.showTouchHud,
        input.touchButtonsMask,
        sound.muted,
        particles,
        pings,
        copiedToastTicks,
        currentFps,
      );
    }

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
