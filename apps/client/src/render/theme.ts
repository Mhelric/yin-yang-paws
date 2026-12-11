import type { ZoneTheme } from "@paws/sim";

/** Colour sets per zone: the journey goes from sunrise to moonrise. */
export interface Theme {
  skyTop: string;
  skyBottom: string;
  sun: string; // sun or moon colour
  sunY: number; // 0..1 of view height
  isMoon: boolean;
  far: string; // distant mountains
  farHi: string;
  mid: string; // mid hills / bamboo
  midHi: string;
  near: string; // foreground bushes
  grass: string;
  grassHi: string;
  grassDark: string;
  dirt: string;
  dirtDark: string;
  dirtLight: string;
  stone: string;
  stoneDark: string;
  stoneLight: string;
  water: string;
  waterHi: string;
  waterDeep: string;
  ambient: string; // overlay tint (multiply-ish), "" = none
  ambientAlpha: number;
  dark: number; // 0..1 cave darkness
  particles: "petals" | "leaves" | "fireflies" | "dust" | "sparkles" | "none";
  cloud: string;
}

export const THEMES: Record<ZoneTheme, Theme> = {
  meadow: {
    skyTop: "#7ec8f2", skyBottom: "#ffd9b8", sun: "#fff1b8", sunY: 0.42, isMoon: false,
    far: "#9fb6e0", farHi: "#c4d3ef", mid: "#6fb38a", midHi: "#8fcf9d", near: "#3f8f5c",
    grass: "#5fc25a", grassHi: "#9be36b", grassDark: "#2f8a49",
    dirt: "#a86a45", dirtDark: "#7a4632", dirtLight: "#c98a5a",
    stone: "#8f8aa3", stoneDark: "#5f5a75", stoneLight: "#b9b4cc",
    water: "#4fb8e8", waterHi: "#bfeeff", waterDeep: "#2f7fc0",
    ambient: "", ambientAlpha: 0, dark: 0, particles: "petals", cloud: "#ffffff",
  },
  creek: {
    skyTop: "#5fb8ef", skyBottom: "#c9f0ff", sun: "#fffbe0", sunY: 0.25, isMoon: false,
    far: "#8bb1d8", farHi: "#b6d0ea", mid: "#4fa68a", midHi: "#72c2a0", near: "#2f8060",
    grass: "#4fbf6a", grassHi: "#8fe48a", grassDark: "#2a8452",
    dirt: "#9a6a4a", dirtDark: "#6e4634", dirtLight: "#bd8a60",
    stone: "#8796a8", stoneDark: "#566476", stoneLight: "#b3c0cf",
    water: "#3fb0e0", waterHi: "#c8f4ff", waterDeep: "#2370b3",
    ambient: "", ambientAlpha: 0, dark: 0, particles: "none", cloud: "#ffffff",
  },
  grove: {
    skyTop: "#8fd6c8", skyBottom: "#effbd8", sun: "#fffff0", sunY: 0.15, isMoon: false,
    far: "#9cc9b0", farHi: "#c0e2cc", mid: "#5aa86a", midHi: "#86cf82", near: "#2f7a45",
    grass: "#64c45a", grassHi: "#a6e874", grassDark: "#357f3e",
    dirt: "#8f6a48", dirtDark: "#664a34", dirtLight: "#b38c62",
    stone: "#8a9a8c", stoneDark: "#5a6a5e", stoneLight: "#b6c6b6",
    water: "#48b8d0", waterHi: "#c8f4f0", waterDeep: "#2a80a0",
    ambient: "", ambientAlpha: 0, dark: 0, particles: "leaves", cloud: "#ffffff",
  },
  ravine: {
    skyTop: "#f29a6a", skyBottom: "#ffe2a0", sun: "#fff0b0", sunY: 0.62, isMoon: false,
    far: "#d18a8a", farHi: "#eab0a0", mid: "#b77a5a", midHi: "#d89a6a", near: "#7a4f3f",
    grass: "#9cc24a", grassHi: "#d8e870", grassDark: "#5f8a34",
    dirt: "#b0704a", dirtDark: "#7f4a35", dirtLight: "#d4935e",
    stone: "#a58c8a", stoneDark: "#73605f", stoneLight: "#cbb4ad",
    water: "#5fa8d0", waterHi: "#ffe8c0", waterDeep: "#3a6ea8",
    ambient: "#ff9a50", ambientAlpha: 0.08, dark: 0, particles: "dust", cloud: "#ffd4b0",
  },
  caves: {
    skyTop: "#1a1430", skyBottom: "#3a2a58", sun: "#e8e4ff", sunY: 0.2, isMoon: true,
    far: "#2a2240", farHi: "#3a3058", mid: "#241c38", midHi: "#342a50", near: "#16122a",
    grass: "#4a8a7a", grassHi: "#6fc2a8", grassDark: "#2a5a52",
    dirt: "#4a3c5a", dirtDark: "#2e2440", dirtLight: "#655478",
    stone: "#5a5070", stoneDark: "#3a3250", stoneLight: "#7c7098",
    water: "#3a6ac0", waterHi: "#9ad0ff", waterDeep: "#203c80",
    ambient: "#2a1a60", ambientAlpha: 0.18, dark: 0.86, particles: "fireflies", cloud: "#5a4a80",
  },
  temple: {
    skyTop: "#141a40", skyBottom: "#3a3a78", sun: "#f4f0ff", sunY: 0.18, isMoon: true,
    far: "#262a58", farHi: "#363a70", mid: "#2a2a5a", midHi: "#3a3a72", near: "#181838",
    grass: "#5aa08a", grassHi: "#8ad0b0", grassDark: "#2f6a5a",
    dirt: "#5a4a6a", dirtDark: "#3a2e4a", dirtLight: "#786890",
    stone: "#6a6890", stoneDark: "#44426a", stoneLight: "#9290b8",
    water: "#3a70c8", waterHi: "#a8d8ff", waterDeep: "#203c88",
    ambient: "#20206a", ambientAlpha: 0.14, dark: 0, particles: "sparkles", cloud: "#4a4a88",
  },
  summit: {
    skyTop: "#0c1030", skyBottom: "#2c2c6a", sun: "#fffbe8", sunY: 0.2, isMoon: true,
    far: "#1e2250", farHi: "#2e3268", mid: "#22224e", midHi: "#32326a", near: "#14142e",
    grass: "#6ab09a", grassHi: "#9ae0c0", grassDark: "#357a66",
    dirt: "#5a4a6a", dirtDark: "#3a2e4a", dirtLight: "#786890",
    stone: "#6a6890", stoneDark: "#44426a", stoneLight: "#9290b8",
    water: "#3a70c8", waterHi: "#a8d8ff", waterDeep: "#203c88",
    ambient: "#1a1a5a", ambientAlpha: 0.12, dark: 0, particles: "sparkles", cloud: "#3a3a78",
  },
};

export const TEMPLE_BRICK = { base: "#8a6a9a", dark: "#5a4470", light: "#b494c0", mortar: "#3e2e52", gold: "#e8c060", red: "#c8485a" };
export const WOOD = { base: "#b07a48", dark: "#7a5032", light: "#d49a60" };
export const BAMBOO = { base: "#8fc95a", dark: "#5a8a34", light: "#c4ec80", node: "#4a7a2a" };
export const INK = { base: "#2a2340", dark: "#141024", light: "#4a3f6a", mark: "#ffc23d" };
export const PAPER = { base: "#f4eee0", dark: "#cfc4b0", light: "#ffffff", mark: "#2cc5aa" };
export const MOSS = { base: "#6aa84a", dark: "#46803a", light: "#9ad070" };
