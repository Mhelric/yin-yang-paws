import { buildDemoLevel } from "@paws/sim";
import { AudioEngine } from "./audio/engine";
import { Display } from "./display";
import { Controls } from "./input/controls";
import { App } from "./ui/app";

const STEP = 1000 / 60;

function boot(): void {
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
  const display = new Display(canvas);
  const controls = new Controls(display);
  display.onResize = () => controls.layout();
  const audio = new AudioEngine();
  const level = buildDemoLevel();
  const app = new App(display, controls, audio, level);
  if (new URLSearchParams(location.search).get("dev") === "1") {
    (window as unknown as { __app: App }).__app = app;
  }

  // Fullscreen + landscape as early as the browser allows: browsers only grant
  // it inside a user gesture, so the very first tap/click/key does it. On touch
  // devices any later tap re-enters fullscreen if the player left it.
  let desktopTried = false;
  let lastTry = 0;
  const tryFullscreen = (touch: boolean): void => {
    if (display.isFullscreen) return;
    if (!touch && desktopTried) return;
    const now = performance.now();
    if (now - lastTry < 800) return;
    lastTry = now;
    desktopTried = true;
    void display.goFullscreen();
  };
  document.addEventListener("touchend", () => tryFullscreen(true), { capture: true, passive: true });
  document.addEventListener("mouseup", () => tryFullscreen(false), { capture: true });
  document.addEventListener("keydown", () => tryFullscreen(false), { capture: true });
  document.addEventListener("fullscreenchange", () => setTimeout(() => display.resize(), 150));

  let acc = 0;
  let last = performance.now();
  const frame = (now: number): void => {
    let dt = now - last;
    last = now;
    if (dt > 250) dt = STEP; // tab was hidden: don't spiral, the session catches up itself
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) {
      app.update();
      acc -= STEP;
      n++;
    }
    if (n === 5) acc = 0;
    app.draw(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const loader = document.getElementById("loader");
  if (loader) loader.remove();
}

boot();
