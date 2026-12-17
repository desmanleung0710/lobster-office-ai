export type MansionFloor = 1 | 2;

export type MansionRoomId =
  | 'pm-room'
  | 'arch-room'
  | 'meeting'
  | 'coder-room'
  | 'res-room'
  | 'qa-room'
  | 'lounge';

export type SpritePose = 'type1' | 'type2' | 'tea' | 'chat' | 'walk1' | 'walk2';

export interface MansionRoomSpec {
  id: MansionRoomId;
  floor: MansionFloor;
  label: string;
  subtitle: string;
  ownerAgentId?: string;
  accent: string;
  wallBg: string;
  /** Left & width in percentage (0..100) of mansion container */
  left: number;
  width: number;
  /** Standing/sitting baseline Y% on that floor */
  floorY: number;
  /** Primary seat or interactive anchor X% */
  seatX: number;
}

export interface MansionDoorSpec {
  id: string;
  floor: MansionFloor;
  x: number;
  roomA: MansionRoomId | 'stairs-2f' | 'stairs-1f';
  roomB: MansionRoomId | 'stairs-2f' | 'stairs-1f';
}

export interface Waypoint {
  x: number;
  y: number;
  floor: MansionFloor;
  doorId?: string;
  isStair?: boolean;
}

/**
 * 2-Story Neighbours-from-Hell Style Cutaway HQ Layout:
 * 2F (y floor = 44%): [CEO 指揮室 0..27] --door-- [架構設計室 27..55] --door-- [會議室 55..87] --door-- [樓梯 87..100]
 * 1F (y floor = 92%): [技術研發部 0..22] --door-- [情報調研室 22..44] --door-- [品保除蟲室 44..66] --door-- [茶水沙發廳 66..87] --door-- [樓梯 87..100]
 */
export const MANSION_ROOMS: Record<MansionRoomId, MansionRoomSpec> = {
  'pm-room': {
    id: 'pm-room',
    floor: 2,
    label: 'CEO 指揮室',
    subtitle: '紅龍指揮官 · Gemini',
    ownerAgentId: 'pm-lobster',
    accent: '#fb7185',
    wallBg: 'linear-gradient(180deg, #2a1826 0%, #1c111b 100%)',
    left: 0,
    width: 27,
    floorY: 44,
    seatX: 12.5,
  },
  'arch-room': {
    id: 'arch-room',
    floor: 2,
    label: '架構設計室',
    subtitle: '金甲架構師 · Claude',
    ownerAgentId: 'arch-lobster',
    accent: '#fbbf24',
    wallBg: 'linear-gradient(180deg, #282018 0%, #1a1510 100%)',
    left: 27,
    width: 28,
    floorY: 44,
    seatX: 40.5,
  },
  meeting: {
    id: 'meeting',
    floor: 2,
    label: '會議室',
    subtitle: '大投影幕 · 團隊討論',
    accent: '#f59e0b',
    wallBg: 'linear-gradient(180deg, #1b2136 0%, #121728 100%)',
    left: 55,
    width: 32,
    floorY: 44,
    seatX: 71,
  },
  'coder-room': {
    id: 'coder-room',
    floor: 1,
    label: '技術研發部',
    subtitle: '青螯工程師 · Grok 4.7',
    ownerAgentId: 'coder-lobster',
    accent: '#34d399',
    wallBg: 'linear-gradient(180deg, #142524 0%, #0d1919 100%)',
    left: 0,
    width: 22,
    floorY: 92,
    seatX: 10.5,
  },
  'res-room': {
    id: 'res-room',
    floor: 1,
    label: '情報調研室',
    subtitle: '藍鬚研究員 · Grok Bot',
    ownerAgentId: 'research-lobster',
    accent: '#38bdf8',
    wallBg: 'linear-gradient(180deg, #142133 0%, #0d1624 100%)',
    left: 22,
    width: 22,
    floorY: 92,
    seatX: 32.5,
  },
  'qa-room': {
    id: 'qa-room',
    floor: 1,
    label: '品保除蟲室',
    subtitle: '紫鉗審查員 · Manus',
    ownerAgentId: 'qa-lobster',
    accent: '#e879f9',
    wallBg: 'linear-gradient(180deg, #241733 0%, #170f22 100%)',
    left: 44,
    width: 22,
    floorY: 92,
    seatX: 54.5,
  },
  lounge: {
    id: 'lounge',
    floor: 1,
    label: '茶水休息廳',
    subtitle: '沙發拎杯飲茶聊天區',
    accent: '#fb923c',
    wallBg: 'linear-gradient(180deg, #291e1a 0%, #1a1311 100%)',
    left: 66,
    width: 21,
    floorY: 92,
    seatX: 74,
  },
};

export const MANSION_DOORS: MansionDoorSpec[] = [
  { id: 'd-2f-pm-arch', floor: 2, x: 27, roomA: 'pm-room', roomB: 'arch-room' },
  { id: 'd-2f-arch-meet', floor: 2, x: 55, roomA: 'arch-room', roomB: 'meeting' },
  { id: 'd-2f-meet-stairs', floor: 2, x: 87, roomA: 'meeting', roomB: 'stairs-2f' },
  { id: 'd-1f-coder-res', floor: 1, x: 22, roomA: 'coder-room', roomB: 'res-room' },
  { id: 'd-1f-res-qa', floor: 1, x: 44, roomA: 'res-room', roomB: 'qa-room' },
  { id: 'd-1f-qa-lounge', floor: 1, x: 66, roomA: 'qa-room', roomB: 'lounge' },
  { id: 'd-1f-lounge-stairs', floor: 1, x: 87, roomA: 'lounge', roomB: 'stairs-1f' },
];

export const MEETING_CHAIR_XS = [60, 65.5, 71, 76.5, 82];
export const LOUNGE_SEAT_XS = [70.5, 74.5, 78.5, 82.5, 68.5];

export const STAIR_TOP = { x: 93.5, y: 44 };
export const STAIR_MID = { x: 97.2, y: 68 };
export const STAIR_BOT = { x: 93.5, y: 92 };

export function inferFloorFromY(y: number): MansionFloor {
  return y < 65 ? 2 : 1;
}

/**
 * Compute door-aware, staircase-aware 2.5D path inside the 2-story cutaway mansion!
 * Automatically inserts doorway checkpoints (with `doorId` to trigger 3D door opening)
 * and staircase landing waypoints when changing between 2F and 1F.
 */
export function computeMansionPath(
  fromX: number,
  fromY: number,
  toX: number,
  toFloor: MansionFloor,
): Waypoint[] {
  const fromFloor = inferFloorFromY(fromY);
  const targetY = toFloor === 2 ? 44 : 92;
  const waypoints: Waypoint[] = [];

  const appendHorizontalDoors = (startX: number, endX: number, floor: MansionFloor, y: number) => {
    const minX = Math.min(startX, endX);
    const maxX = Math.max(startX, endX);
    const doors = MANSION_DOORS.filter(
      (d) => d.floor === floor && d.x > minX + 0.5 && d.x < maxX - 0.5,
    ).sort((a, b) => (endX >= startX ? a.x - b.x : b.x - a.x));

    for (const d of doors) {
      waypoints.push({ x: d.x, y, floor, doorId: d.id });
    }
  };

  if (fromFloor === toFloor) {
    appendHorizontalDoors(fromX, toX, fromFloor, targetY);
    waypoints.push({ x: toX, y: targetY, floor: toFloor });
    return waypoints;
  }

  // Cross-floor navigation via the right-side two-flight staircase!
  const startY = fromFloor === 2 ? 44 : 92;
  appendHorizontalDoors(fromX, STAIR_TOP.x, fromFloor, startY);
  waypoints.push({ x: STAIR_TOP.x, y: startY, floor: fromFloor, isStair: true });
  waypoints.push({ x: STAIR_MID.x, y: STAIR_MID.y, floor: fromFloor, isStair: true });
  waypoints.push({ x: STAIR_BOT.x, y: targetY, floor: toFloor, isStair: true });
  appendHorizontalDoors(STAIR_BOT.x, toX, toFloor, targetY);
  waypoints.push({ x: toX, y: targetY, floor: toFloor });

  return waypoints;
}
