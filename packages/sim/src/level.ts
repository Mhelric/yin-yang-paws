import {
  TILE_BAMBOO_PLAT,
  TILE_EARTH,
  TILE_EMPTY,
  TILE_GRASS_TOP,
  TILE_MOSS_CUSHION,
  TILE_SIZE,
  TILE_SPIKE,
  TILE_STONE,
  TILE_SUB,
  TILE_WATER_DEEP,
  TILE_WATER_TOP,
} from "./constants";
import type { LevelDef } from "./types";

/**
 * Handcrafted Polished One-Level Demo: "Whispering Bamboo Creek" (84 x 18 tiles = 1344 x 288 px)
 *
 * 4 Seamless Cooperative Acts:
 *  - Act 1 (Tiles 0..20): Sunny Meadow Awakening -> 3-tile & 4-tile Bamboo Terrace!
 *      Carrying the egg caps jump to ~2.4 tiles, so couples MUST either Stack (Cat Tower!)
 *      or climb up empty-pawed and pass/catch the Egg onto the Mossy Cushion!
 *  - Act 2 (Tiles 21..43): Whispering Creek & Bamboo Ferry ->
 *      Wide river (tiles 26..36). Empty-pawed cat can swim across or stand on the Riverbank
 *      Stone Plate (powers the Moving Bamboo Raft) while partner ferries the Egg across,
 *      then hits the Far-Bank Latch Plate to open the Bamboo Gate permanently!
 *  - Act 3 (Tiles 44..64): Breezy Ravine & Updraft Relay ->
 *      Swirling Wind Updraft columns lift cats & tossed eggs skyward! Features a high cliff
 *      perch + a 2-Weight Yin-Yang Altar Plate (requires BOTH cats or Cat+Egg together!)
 *      that raises the Ancient Stone Gate.
 *  - Act 4 (Tiles 65..83): Dual Waterfall Crossing & Moonlit Sacred Nest ->
 *      Two synchronized wind/raft hops over sparkling rapids into the Sacred Bamboo Shrine
 *      where BOTH cats + the Egg trigger the Hatching Celebration!
 */
export function buildDemoLevel(): LevelDef {
  const width = 84;
  const height = 18;
  const tiles = new Uint8Array(width * height);

  const setTile = (tx: number, ty: number, id: number): void => {
    if (tx >= 0 && tx < width && ty >= 0 && ty < height) {
      tiles[ty * width + tx] = id;
    }
  };

  const fillRect = (x0: number, y0: number, x1: number, y1: number, id: number): void => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        setTile(x, y, id);
      }
    }
  };

  const fillGround = (x0: number, x1: number, topY: number): void => {
    for (let x = x0; x <= x1; x++) {
      setTile(x, topY, TILE_GRASS_TOP);
      for (let y = topY + 1; y < height; y++) {
        setTile(x, y, TILE_EARTH);
      }
    }
  };

  // Left & Right World Boundary Stone Walls
  fillRect(0, 0, 0, height - 1, TILE_STONE);
  fillRect(width - 1, 0, width - 1, height - 1, TILE_STONE);

  // =========================================================================
  // ACT 1: SUNNY MEADOW & THE FIRST TERRACE (x: 1..20)
  // =========================================================================
  // Meadow floor at y = 14 (pixels y = 224)
  fillGround(1, 13, 14);
  // Gentle 1-tile pedestal for the Egg at x = 6, y = 13 (moss cushion!)
  setTile(6, 13, TILE_MOSS_CUSHION);

  // Small 2-tile warm-up step at x = 11..13, y = 12..13
  fillGround(11, 13, 12);

  // High Terrace at x = 14..22, topY = 9 (3 tiles above y=12 -> 48px! Carry jump is only 39px!)
  // Wait: solo cat from y=12 can jump 50px (reaches y=9 easily!), OR stacked cats reach easily,
  // then partner tosses Egg up onto the soft Moss Cushion at x=14..15, y=9!
  fillGround(14, 22, 9);
  setTile(14, 9, TILE_MOSS_CUSHION);
  setTile(15, 9, TILE_MOSS_CUSHION);

  // =========================================================================
  // ACT 2: WHISPERING CREEK & THE FERRY RAFT (x: 23..43)
  // =========================================================================
  // Step down to riverbank at x = 23..26, topY = 12
  fillGround(23, 26, 12);

  // Riverbed from x = 27..36: water surface at y = 13, deep water y = 14..15, earth floor y = 16..17
  for (let x = 27; x <= 36; x++) {
    setTile(x, 13, TILE_WATER_TOP);
    setTile(x, 14, TILE_WATER_DEEP);
    setTile(x, 15, TILE_WATER_DEEP);
    setTile(x, 16, TILE_EARTH);
    setTile(x, 17, TILE_EARTH);
  }

  // Mid-river stone pillar island (x = 31..32, y = 12)? Wait: the Moving Bamboo Raft glides across
  // x = 27..35 at y = 12! Keep x = 27..36 clear at y = 11..12 so the raft glides unobstructed!
  // Overhead bamboo canopy arch with a blocked Stone Floodgate at x = 39!
  fillGround(37, 44, 12);
  setTile(37, 12, TILE_MOSS_CUSHION); // Safe catch pad on far bank!

  // Stone Gatehouse frame above x = 40 (tiles y = 5..8 solid stone ceiling so you must open Gate 0 at y=9..11)
  fillRect(40, 0, 41, 8, TILE_STONE);

  // =========================================================================
  // ACT 3: BREEZY RAVINE & UPDRAFT RELAY (x: 45..64)
  // =========================================================================
  // Ravine floor with safe mossy bottom & spike pit hazard under the updrafts?
  // Remember 2-Crack Forgiveness + Bite-Sized Checkpoints: let's put shallow creek water / thorny brambles
  // at the very bottom of the ravine (y = 16) so Wind Updrafts feel thrilling!
  fillGround(45, 47, 12);

  // Ravine chasm x = 48..57: bramble spikes at y = 16, stone floor y = 17, BUT soaring Wind Updrafts above!
  for (let x = 48; x <= 57; x++) {
    setTile(x, 16, TILE_SPIKE);
    setTile(x, 17, TILE_STONE);
  }

  // Mid-air floating island in ravine (x = 51..53, topY = 9) with Moss Cushion on left edge!
  fillRect(51, 9, 53, 10, TILE_STONE);
  setTile(51, 9, TILE_MOSS_CUSHION);
  setTile(52, 9, TILE_GRASS_TOP);
  setTile(53, 9, TILE_MOSS_CUSHION);

  // High Upper Cliff Altar (x = 58..65, topY = 7) — reached by riding Wind Updraft 2!
  fillGround(58, 65, 7);
  setTile(58, 7, TILE_MOSS_CUSHION);
  setTile(59, 7, TILE_MOSS_CUSHION);

  // Ancient Stone Gatehouse at x = 64 (ceiling y = 0..3, Gate 1 blocks y = 4..6 until 2-Weight Plate pressed!)
  fillRect(64, 0, 64, 3, TILE_STONE);

  // =========================================================================
  // ACT 4: WATERFALL CROSSING & SACRED MOONLIT SHRINE (x: 66..82)
  // =========================================================================
  // Terraced descent toward waterfall crossing
  fillGround(66, 68, 9);
  setTile(67, 9, TILE_MOSS_CUSHION);

  // Sparkling Waterfall Pool (x = 69..75): water surface at y = 13, deep y = 14..15
  for (let x = 69; x <= 75; x++) {
    setTile(x, 13, TILE_WATER_TOP);
    setTile(x, 14, TILE_WATER_DEEP);
    setTile(x, 15, TILE_WATER_DEEP);
    setTile(x, 16, TILE_EARTH);
    setTile(x, 17, TILE_EARTH);
  }

  // Two small stepping bamboo platforms + central wind updraft for a joyful final pass-and-catch!
  setTile(70, 10, TILE_BAMBOO_PLAT);
  setTile(71, 10, TILE_BAMBOO_PLAT);
  setTile(73, 8, TILE_BAMBOO_PLAT);
  setTile(74, 8, TILE_BAMBOO_PLAT);

  // Sacred Moonlit Shrine Plateau (x = 76..82, topY = 8)
  fillGround(76, 82, 8);
  setTile(76, 8, TILE_MOSS_CUSHION);
  setTile(79, 8, TILE_MOSS_CUSHION); // Sacred Nest Center!
  setTile(80, 8, TILE_MOSS_CUSHION);

  // Decorative floating bamboo eaves over Sacred Shrine (one-way platforms)
  for (let x = 78; x <= 81; x++) {
    setTile(x, 4, TILE_BAMBOO_PLAT);
  }

  // Clear top sky row just in case
  for (let x = 1; x < width - 1; x++) {
    if (tiles[0 * width + x] === TILE_EMPTY) {
      setTile(x, 0, TILE_EMPTY);
    }
  }

  return {
    width,
    height,
    tiles,
    checkpoints: [
      {
        // CP 0: Meadow Start
        id: 0,
        tileX: 4,
        tileY: 13,
        spawn0X: 3 * TILE_SUB,
        spawn0Y: 12 * TILE_SUB,
        spawn1X: 4 * TILE_SUB + 8 * 16,
        spawn1Y: 12 * TILE_SUB,
        eggSpawnX: 6 * TILE_SUB + 3 * 16,
        eggSpawnY: 12 * TILE_SUB,
      },
      {
        // CP 1: Upper Bamboo Terrace
        id: 1,
        tileX: 19,
        tileY: 8,
        spawn0X: 17 * TILE_SUB,
        spawn0Y: 7 * TILE_SUB,
        spawn1X: 18 * TILE_SUB + 8 * 16,
        spawn1Y: 7 * TILE_SUB,
        eggSpawnX: 20 * TILE_SUB,
        eggSpawnY: 7 * TILE_SUB,
      },
      {
        // CP 2: Beyond the Creek Gate
        id: 2,
        tileX: 43,
        tileY: 11,
        spawn0X: 42 * TILE_SUB,
        spawn0Y: 10 * TILE_SUB,
        spawn1X: 43 * TILE_SUB + 4 * 16,
        spawn1Y: 10 * TILE_SUB,
        eggSpawnX: 44 * TILE_SUB + 4 * 16,
        eggSpawnY: 10 * TILE_SUB,
      },
      {
        // CP 3: High Ravine Cliff (Before Final Waterfall)
        id: 3,
        tileX: 66,
        tileY: 8,
        spawn0X: 66 * TILE_SUB,
        spawn0Y: 7 * TILE_SUB + 8 * 16,
        spawn1X: 67 * TILE_SUB,
        spawn1Y: 7 * TILE_SUB + 8 * 16,
        eggSpawnX: 67 * TILE_SUB + 10 * 16,
        eggSpawnY: 7 * TILE_SUB + 8 * 16,
      },
    ],
    windZones: [
      // Ravine Wind 1: Lifts from chasm up to Mid-Air Island (x: 48..50, y: 7..15)
      {
        x: 48 * TILE_SUB,
        y: 7 * TILE_SUB,
        w: 3 * TILE_SUB,
        h: 8 * TILE_SUB + 8 * 16,
      },
      // Ravine Wind 2: Lifts from Mid-Air Island up to High Cliff Altar (x: 54..57, y: 4..15)
      {
        x: 54 * TILE_SUB + 8 * 16,
        y: 4 * TILE_SUB,
        w: 3 * TILE_SUB,
        h: 11 * TILE_SUB + 8 * 16,
      },
      // Waterfall Mist Updraft: Center of final waterfall pool (x: 71.5..73, y: 5..12)
      {
        x: 71 * TILE_SUB + 8 * 16,
        y: 5 * TILE_SUB,
        w: 2 * TILE_SUB,
        h: 7 * TILE_SUB + 8 * 16,
      },
    ],
    plates: [
      // Plate 0 (Near Riverbank x=24..25, y=12): Hold to power the Bamboo Ferry Raft across the river!
      {
        id: 0,
        x: 24 * TILE_SUB,
        y: 12 * TILE_SUB,
        w: 2 * TILE_SUB,
        requiredWeight: 1,
        latchesGateId: -1,
        drivesGateId: -1,
        drivesRaftId: 0,
      },
      // Plate 1 (Far Riverbank x=38..39, y=12): Permanent Latch! Opens Creek Gate 0 AND powers Raft so partner can cross!
      {
        id: 1,
        x: 38 * TILE_SUB,
        y: 12 * TILE_SUB,
        w: 2 * TILE_SUB,
        requiredWeight: 1,
        latchesGateId: 0,
        drivesGateId: 0,
        drivesRaftId: 0,
      },
      // Plate 2 (High Ravine Yin-Yang Pedestal x=61..62, y=7): Requires Weight >= 2 (Both Cats OR 1 Cat holding Egg!)
      {
        id: 2,
        x: 61 * TILE_SUB,
        y: 7 * TILE_SUB,
        w: 2 * TILE_SUB + 4 * 16,
        requiredWeight: 2,
        latchesGateId: 1,
        drivesGateId: 1,
        drivesRaftId: -1,
      },
    ],
    gates: [
      // Gate 0: Creek Stone Floodgate at x=40..41, blocking y=9..11 (3 tiles tall = 48px)
      {
        id: 0,
        x: 40 * TILE_SUB + 2 * 16,
        yClosed: 9 * TILE_SUB,
        yOpen: 6 * TILE_SUB,
        w: TILE_SIZE * 16 + 12 * 16,
        h: 3 * TILE_SUB,
      },
      // Gate 1: Ravine Summit Gate at x=64, blocking y=4..6 (3 tiles tall = 48px)
      {
        id: 1,
        x: 64 * TILE_SUB,
        yClosed: 4 * TILE_SUB,
        yOpen: 1 * TILE_SUB,
        w: TILE_SUB,
        h: 3 * TILE_SUB,
      },
    ],
    rafts: [
      // Raft 0: Bamboo Ferry across Whispering Creek (x=27 -> x=35 at y=12.25)
      {
        id: 0,
        xStart: 27 * TILE_SUB,
        xEnd: 34 * TILE_SUB + 12 * 16,
        y: 12 * TILE_SUB + 4 * 16,
        w: 2 * TILE_SUB + 4 * 16, // 36px wide bamboo raft
        h: 8 * 16, // 8px thick
      },
    ],
    goalX: 79 * TILE_SUB + 8 * 16,
    goalY: 8 * TILE_SUB,
    signposts: [
      {
        tileX: 8,
        tileY: 13,
        lines: ["CARRY EGG TOGETHER!", "STACK OR TOSS UP!"],
      },
      {
        tileX: 23,
        tileY: 11,
        lines: ["STEP ON STONE PLATE", "TO FERRY YOUR LOVE"],
      },
      {
        tileX: 46,
        tileY: 11,
        lines: ["TOSS INTO WIND!", "2 WEIGHTS OPEN GATE"],
      },
      {
        tileX: 78,
        tileY: 7,
        lines: ["SACRED NEST", "BRING EGG BOTH HERE"],
      },
    ],
  };
}
