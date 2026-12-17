import type { AgentWorkState, OfficeZone } from '../types/office';

export interface Point {
  x: number;
  y: number;
}

export const WORLD_W = 480;
export const WORLD_H = 300;

/** Target slots per office zone for up to 5 lobsters so they never stack on top of each other */
export const ZONE_SLOTS: Record<OfficeZone, Point[]> = {
  lounge: [
    { x: 56, y: 102 },
    { x: 94, y: 102 },
    { x: 132, y: 108 },
    { x: 72, y: 134 },
    { x: 118, y: 136 },
  ],
  meeting: [
    { x: 214, y: 84 },
    { x: 256, y: 78 },
    { x: 294, y: 88 },
    { x: 224, y: 130 },
    { x: 282, y: 130 },
  ],
  desk: [
    { x: 78, y: 214 },
    { x: 162, y: 214 },
    { x: 246, y: 214 },
    { x: 120, y: 254 },
    { x: 204, y: 254 },
  ],
  server: [
    { x: 374, y: 98 },
    { x: 414, y: 102 },
    { x: 392, y: 132 },
    { x: 432, y: 126 },
    { x: 356, y: 126 },
  ],
  bug: [
    { x: 368, y: 216 },
    { x: 412, y: 218 },
    { x: 388, y: 250 },
    { x: 430, y: 246 },
    { x: 344, y: 244 },
  ],
};

/** Clickable wall poster hotspot for "昨日小記" (Daily Memo) */
export const MEMO_POSTER_RECT = { x: 164, y: 12, w: 38, h: 32 };

export function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawOfficeBackground(
  ctx: CanvasRenderingContext2D,
  tick: number,
  activeStates: Set<AgentWorkState>,
) {
  // 1. Cozy back wall
  px(ctx, 0, 0, WORLD_W, 56, '#261d38');
  px(ctx, 0, 50, WORLD_W, 6, '#1a1329');
  // Subtle wallpaper stripes
  for (let x = 0; x < WORLD_W; x += 16) {
    px(ctx, x, 0, 2, 50, '#2c2240');
  }

  // 2. Warm wooden tiled floor
  px(ctx, 0, 56, WORLD_W, WORLD_H - 56, '#34263b');
  for (let y = 56; y < WORLD_H; y += 16) {
    for (let x = 0; x < WORLD_W; x += 24) {
      const alt = ((x / 24 + (y - 56) / 16) | 0) % 2 === 0;
      px(ctx, x, y, 23, 15, alt ? '#3a2b42' : '#33253a');
    }
  }

  // 3. Zone rugs & floor markings
  // Lounge warm cozy rug (top-left)
  px(ctx, 20, 74, 146, 82, '#4c2c44');
  px(ctx, 24, 78, 138, 74, '#5e3551');
  px(ctx, 28, 82, 130, 66, '#4d2b45');

  // Meeting room zone mat (center-top)
  px(ctx, 186, 68, 138, 88, '#26384f');
  px(ctx, 190, 72, 130, 80, '#2d4460');

  // Dev workstations floor strip (bottom-left/center)
  px(ctx, 24, 174, 276, 108, '#26343c');
  px(ctx, 28, 178, 268, 100, '#2c3d46');

  // Server room metallic tile (top-right)
  px(ctx, 340, 64, 126, 92, '#1f293d');
  px(ctx, 344, 68, 118, 84, '#25324a');

  // Bug corner caution mat (bottom-right)
  px(ctx, 326, 174, 140, 108, '#3d1f2d');
  px(ctx, 330, 178, 132, 100, '#4a2335');
  // Caution stripes along top edge of bug zone
  for (let sx = 330; sx < 458; sx += 12) {
    px(ctx, sx, 178, 6, 4, '#f59e0b');
    px(ctx, sx + 6, 178, 6, 4, '#1e1b2e');
  }

  // 4. Wall decorations
  // Cozy night window with stars (top-left)
  px(ctx, 24, 10, 54, 32, '#161124');
  px(ctx, 27, 13, 48, 26, '#13203d');
  px(ctx, 50, 13, 2, 26, '#4a3d63');
  px(ctx, 27, 25, 48, 2, '#4a3d63');
  // Twinkling stars in window
  const starA = tick % 40 < 20 ? '#fef08a' : '#94a3b8';
  const starB = (tick + 15) % 40 < 20 ? '#38bdf8' : '#fef08a';
  px(ctx, 34, 18, 2, 2, starA);
  px(ctx, 43, 21, 1, 1, '#ffffff');
  px(ctx, 62, 17, 2, 2, starB);
  px(ctx, 68, 31, 1, 1, '#fef08a');
  // Crescent moon
  px(ctx, 58, 29, 4, 4, '#fde047');
  px(ctx, 60, 29, 3, 3, '#13203d');

  // Wall clock
  px(ctx, 106, 15, 18, 18, '#64748b');
  px(ctx, 108, 17, 14, 14, '#f8fafc');
  px(ctx, 114, 19, 2, 6, '#1e293b');
  px(ctx, 114, 23, 5, 2, '#ef4444');

  // Clickable "昨日小記" Corkboard Poster!
  const { x: mx, y: my, w: mw, h: mh } = MEMO_POSTER_RECT;
  px(ctx, mx - 2, my - 2, mw + 4, mh + 4, '#92400e');
  px(ctx, mx, my, mw, mh, '#d97706');
  // Yellow sticky notes pinned on corkboard
  px(ctx, mx + 4, my + 4, 13, 12, '#fef08a');
  px(ctx, mx + 6, my + 7, 9, 1, '#92400e');
  px(ctx, mx + 6, my + 10, 7, 1, '#92400e');
  px(ctx, mx + 20, my + 5, 14, 11, '#fbcfe8');
  px(ctx, mx + 22, my + 8, 9, 1, '#9d174d');
  px(ctx, mx + 8, my + 18, 22, 10, '#bae6fd');
  px(ctx, mx + 10, my + 21, 16, 1, '#0369a1');
  px(ctx, mx + 10, my + 24, 12, 1, '#0369a1');
  // Glowing indicator dot on memo board
  if (tick % 30 < 18) {
    px(ctx, mx + mw - 5, my + 2, 3, 3, '#ef4444');
  }

  // Meeting Room Holographic Whiteboard (center wall)
  px(ctx, 218, 10, 84, 34, '#475569');
  px(ctx, 221, 13, 78, 28, '#0f172a');
  const discussing = activeStates.has('discussing');
  px(ctx, 226, 18, 22, 3, discussing ? '#f59e0b' : '#38bdf8');
  px(ctx, 226, 24, 48, 2, '#34d399');
  px(ctx, 226, 29, 36, 2, '#a78bfa');
  px(ctx, 226, 34, 56, 2, discussing && tick % 16 < 8 ? '#fb7185' : '#475569');
  // Mini flowchart box on whiteboard
  px(ctx, 276, 17, 18, 12, '#1e293b');
  px(ctx, 279, 20, 12, 6, discussing ? '#f59e0b' : '#38bdf8');

  // 5. Furniture & Interactive Props

  // --- LOUNGE: Sofa + Coffee Bar + Sleeping Office Cat ---
  // Cozy retro red-plum sofa
  px(ctx, 32, 66, 70, 20, '#881337');
  px(ctx, 36, 68, 62, 12, '#be123c');
  px(ctx, 30, 72, 6, 16, '#9f1239');
  px(ctx, 98, 72, 6, 16, '#9f1239');
  px(ctx, 36, 80, 30, 8, '#e11d48');
  px(ctx, 68, 80, 30, 8, '#e11d48');

  // Coffee machine table
  px(ctx, 118, 66, 36, 20, '#78350f');
  px(ctx, 120, 68, 32, 10, '#92400e');
  // Espresso machine
  px(ctx, 126, 56, 18, 16, '#334155');
  px(ctx, 128, 58, 14, 6, '#94a3b8');
  px(ctx, 132, 65, 6, 5, '#0f172a');
  px(ctx, 134, 67, 2, 3, '#f8fafc'); // mug
  // Rising pixel coffee steam
  const steamOffset = Math.floor(tick / 8) % 4;
  px(ctx, 134, 53 - steamOffset, 2, 2, 'rgba(255,255,255,0.6)');
  px(ctx, 137, 51 - ((steamOffset + 2) % 4), 2, 2, 'rgba(255,255,255,0.4)');

  // Cute pixel ginger cat sleeping on lounge rug
  const catTail = Math.floor(tick / 14) % 2;
  px(ctx, 36, 138, 14, 8, '#fb923c');
  px(ctx, 34, 136, 6, 6, '#fdba74'); // head
  px(ctx, 34, 134, 2, 2, '#ea580c'); // ear
  px(ctx, 38, 134, 2, 2, '#ea580c'); // ear
  px(ctx, 35, 138, 1, 1, '#0f172a'); // closed eye
  px(ctx, 38, 138, 1, 1, '#0f172a');
  px(ctx, 50, 140 - catTail * 2, 4, 2, '#ea580c'); // wagging tail

  // Potted Monstera plant
  px(ctx, 152, 134, 10, 10, '#b45309');
  px(ctx, 150, 124, 14, 10, '#16a34a');
  px(ctx, 153, 120, 8, 6, '#22c55e');

  // --- MEETING ROOM: Round Table ---
  px(ctx, 224, 92, 62, 28, '#78350f');
  px(ctx, 228, 94, 54, 22, '#b45309');
  px(ctx, 232, 97, 46, 16, '#d97706');
  // Center meeting hologram puck
  px(ctx, 250, 102, 10, 6, discussing ? '#38bdf8' : '#475569');
  if (discussing) {
    const pulse = tick % 12 < 6 ? '#fef08a' : '#38bdf8';
    px(ctx, 252, 99, 6, 3, pulse);
  }

  // --- WORKSTATIONS: 3 Coding Desks ---
  const coding =
    activeStates.has('writing') ||
    activeStates.has('researching') ||
    activeStates.has('executing');
  const deskXs = [52, 136, 220];
  deskXs.forEach((dx, idx) => {
    // Desk body
    px(ctx, dx, 188, 56, 20, '#713f12');
    px(ctx, dx + 2, 190, 52, 12, '#a16207');
    // Monitor
    px(ctx, dx + 14, 174, 28, 18, '#1e293b');
    px(ctx, dx + 16, 176, 24, 13, coding ? '#0c4a6e' : '#0f172a');
    px(ctx, dx + 25, 192, 6, 3, '#475569');
    // Animated code lines on monitor
    if (coding) {
      const shift = Math.floor((tick + idx * 5) / 6) % 3;
      px(ctx, dx + 18, 178 + shift * 3, 12, 2, '#34d399');
      px(ctx, dx + 18, 181 + ((shift + 1) % 3) * 3, 18, 2, '#38bdf8');
      px(ctx, dx + 18, 184, 9, 2, '#f472b6');
    } else {
      px(ctx, dx + 22, 181, 12, 2, '#334155');
    }
    // Keyboard
    px(ctx, dx + 16, 196, 24, 4, '#334155');
    px(ctx, dx + 18, 197, 20, 2, '#94a3b8');
  });

  // --- SERVER ROOM: 3 Server Racks ---
  const syncing = activeStates.has('syncing');
  for (let i = 0; i < 3; i++) {
    const sx = 352 + i * 36;
    px(ctx, sx, 34, 28, 44, '#0f172a');
    px(ctx, sx + 2, 36, 24, 40, '#1e293b');
    for (let row = 0; row < 5; row++) {
      const ry = 40 + row * 7;
      px(ctx, sx + 4, ry, 20, 4, '#334155');
      const blink = ((tick + i * 7 + row * 3) % (syncing ? 8 : 24)) < (syncing ? 4 : 10);
      const ledColor = syncing
        ? blink
          ? '#38bdf8'
          : '#34d399'
        : blink
          ? '#22c55e'
          : '#475569';
      px(ctx, sx + 6, ry + 1, 3, 2, ledColor);
      px(ctx, sx + 11, ry + 1, 2, 2, row % 2 === 0 ? '#f59e0b' : '#38bdf8');
    }
  }

  // --- BUG CORNER: Diagnostic Terminal & Warning Beacon ---
  const hasBug = activeStates.has('error');
  px(ctx, 412, 186, 44, 24, '#334155');
  px(ctx, 416, 189, 36, 14, hasBug ? '#450a0a' : '#0f172a');
  // Warning beacon on top
  const beaconLit = hasBug && tick % 10 < 5;
  px(ctx, 430, 178, 8, 8, beaconLit ? '#fb7185' : '#7f1d1d');
  if (beaconLit) {
    px(ctx, 426, 174, 16, 16, 'rgba(244, 63, 94, 0.25)');
  }
  // Tiny jumping pixel bug when in error state
  if (hasBug) {
    const hop = Math.abs(Math.sin(tick * 0.25)) * 5;
    px(ctx, 428, 194 - hop, 8, 6, '#fb7185');
    px(ctx, 426, 193 - hop, 2, 2, '#fda4af');
    px(ctx, 436, 193 - hop, 2, 2, '#fda4af');
    px(ctx, 430, 196 - hop, 1, 1, '#fff');
    px(ctx, 433, 196 - hop, 1, 1, '#fff');
  } else {
    px(ctx, 424, 195, 20, 2, '#22c55e');
  }
}

/**
 * Draw an adorable original 16x16 pixel lobster sprite with role color & state animation
 */
export function drawPixelLobster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  state: AgentWorkState,
  tick: number,
  isWalking: boolean,
  isSelected: boolean,
) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  const bob = isWalking ? Math.round(Math.sin(tick * 0.45) * 2) : Math.round(Math.sin(tick * 0.12));
  const clawAnim =
    state === 'writing' || state === 'executing'
      ? tick % 6 < 3
        ? -2
        : 1
      : state === 'discussing'
        ? tick % 12 < 6
          ? -2
          : 0
        : 0;

  // Selection halo
  if (isSelected) {
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 8, 15, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  const by = cy - 12 + bob;

  // Antennae (bobbing)
  const ant = tick % 18 < 9 ? 0 : 1;
  px(ctx, cx - 5, by - 4 + ant, 2, 4, color);
  px(ctx, cx - 7, by - 6 + ant, 2, 2, '#fde047');
  px(ctx, cx + 3, by - 4 - ant, 2, 4, color);
  px(ctx, cx + 5, by - 6 - ant, 2, 2, '#fde047');

  // Left & right big cute pincers
  px(ctx, cx - 12, by + 2 + clawAnim, 4, 6, color);
  px(ctx, cx - 14, by + 1 + clawAnim, 3, 3, color);
  px(ctx, cx + 8, by + 2 - clawAnim, 4, 6, color);
  px(ctx, cx + 11, by + 1 - clawAnim, 3, 3, color);

  // Main rounded lobster body
  px(ctx, cx - 7, by, 14, 13, color);
  px(ctx, cx - 8, by + 2, 16, 9, color);
  // Warm belly highlight
  px(ctx, cx - 4, by + 6, 8, 5, 'rgba(255,255,255,0.22)');

  // Tail segments
  px(ctx, cx - 5, by + 13, 10, 3, color);
  px(ctx, cx - 7, by + 15, 4, 2, color);
  px(ctx, cx + 3, by + 15, 4, 2, color);

  // Expressive eyes
  px(ctx, cx - 5, by + 2, 3, 3, '#ffffff');
  px(ctx, cx + 2, by + 2, 3, 3, '#ffffff');
  const eyeShift = state === 'error' ? 1 : 0;
  px(ctx, cx - 4 + eyeShift, by + 3, 2, 2, '#0f172a');
  px(ctx, cx + 2 + eyeShift, by + 3, 2, 2, '#0f172a');

  // State-specific tiny pixel prop
  if (state === 'idle') {
    // Little coffee cup in right pincer
    px(ctx, cx + 10, by + 5, 4, 4, '#f8fafc');
    px(ctx, cx + 11, by + 6, 2, 2, '#78350f');
  } else if (state === 'error') {
    // Sweat drop + red alert spark
    px(ctx, cx + 9, by - 4, 2, 4, '#38bdf8');
    if (tick % 10 < 5) {
      px(ctx, cx - 1, by - 10, 2, 4, '#fb7185');
      px(ctx, cx - 1, by - 5, 2, 2, '#fb7185');
    }
  } else if (state === 'writing' || state === 'executing') {
    // Glowing sparks above head
    if (tick % 8 < 4) {
      px(ctx, cx - 9, by - 5, 2, 2, '#34d399');
      px(ctx, cx + 8, by - 3, 2, 2, '#38bdf8');
    }
  } else if (state === 'researching') {
    // Tiny magnifying glass
    px(ctx, cx + 10, by - 1, 5, 5, '#38bdf8');
    px(ctx, cx + 11, by, 3, 3, '#e0f2fe');
    px(ctx, cx + 14, by + 4, 2, 3, '#94a3b8');
  } else if (state === 'syncing') {
    // Orbiting sync pixel
    const angle = tick * 0.25;
    px(ctx, cx + Math.cos(angle) * 12, by - 4 + Math.sin(angle) * 3, 3, 3, '#60a5fa');
  }
}
