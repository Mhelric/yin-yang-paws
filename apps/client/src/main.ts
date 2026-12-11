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

  // fullscreen + landscape on the first touch (phones)
  let fsTried = false;
  canvas.addEventListener("touchend", () => {
    if (fsTried) return;
    fsTried = true;
    void display.goFullscreen();
  });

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
