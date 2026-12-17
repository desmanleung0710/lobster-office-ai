import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Play, StickyNote } from 'lucide-react';
import {
  AGENT_AVATARS,
  AGENT_CHIBIS,
  AGENT_PRIVATE_ROOM,
  PROVIDER_SPECS,
  ROOM_SCENES,
  STATE_META,
  type DedicatedRoomId,
  type LobsterAgent,
} from '../types/office';

interface OfficeCanvasProps {
  agents: LobsterAgent[];
  activeRoom: DedicatedRoomId;
  selectedAgentId: string | null;
  isRunning?: boolean;
  onChangeRoom: (room: DedicatedRoomId) => void;
  onSelectAgent: (agentId: string) => void;
  onOpenMemo: () => void;
  onQuickDemo?: () => void;
}

interface DoorplateSpec {
  roomId: Exclude<DedicatedRoomId, 'panorama'>;
  ownerAgentId?: string;
  label: string;
  subtitle: string;
  accent: string;
  /** Spatial doorplate coordinates on the 3D HQ Panorama! */
  x: number;
  y: number;
}

export const HQ_DOORPLATES: DoorplateSpec[] = [
  {
    roomId: 'pm-room',
    ownerAgentId: 'pm-lobster',
    label: '👑 總監指揮室',
    subtitle: '紅龍指揮官 · 紅金全景',
    accent: '#fb7185',
    x: 50,
    y: 34,
  },
  {
    roomId: 'res-room',
    ownerAgentId: 'research-lobster',
    label: '🔍 情報調研室',
    subtitle: '藍鬚研究員 · 冰藍星圖',
    accent: '#38bdf8',
    x: 24,
    y: 44,
  },
  {
    roomId: 'meeting',
    label: '🗣️ 圓桌會議室',
    subtitle: '全員任務討論專區',
    accent: '#a855f7',
    x: 50,
    y: 55,
  },
  {
    roomId: 'lounge',
    label: '☕ 茶水沙發廳',
    subtitle: '藍沙發飲茶聊天區',
    accent: '#f59e0b',
    x: 81,
    y: 57,
  },
  {
    roomId: 'coder-room',
    ownerAgentId: 'coder-lobster',
    label: '💻 程式研發室',
    subtitle: '青螯工程師 · 翠綠寫碼',
    accent: '#34d399',
    x: 25,
    y: 74,
  },
  {
    roomId: 'arch-room',
    ownerAgentId: 'arch-lobster',
    label: '📐 架構設計室',
    subtitle: '金甲架構師 · 暖金藍圖',
    accent: '#fbbf24',
    x: 50,
    y: 77,
  },
  {
    roomId: 'qa-room',
    ownerAgentId: 'qa-lobster',
    label: '🛡️ 品保除蟲室',
    subtitle: '紫鉗審查員 · 霓虹紫實驗室',
    accent: '#e879f9',
    x: 75,
    y: 76,
  },
];

const ROOM_NAME_MAP: Record<DedicatedRoomId, string> = {
  panorama: '🏢 總部 3D 全景',
  'pm-room': '👑 總監指揮室',
  'arch-room': '📐 架構設計室',
  'coder-room': '💻 程式研發室',
  'res-room': '🔍 情報調研室',
  'qa-room': '🛡️ 品保除蟲室',
  meeting: '🗣️ 圓桌會議室',
  lounge: '☕ 茶水沙發廳',
};

interface SeatSpot {
  x: number;
  y: number;
  scale: number;
  posture: 'chair' | 'sofa' | 'meeting';
}

const PRIVATE_ROOM_SEAT: Record<string, SeatSpot> = {
  'pm-room': { x: 50, y: 63, scale: 1.18, posture: 'chair' },
  'arch-room': { x: 50, y: 66, scale: 1.2, posture: 'chair' },
  'coder-room': { x: 46, y: 67, scale: 1.2, posture: 'chair' },
  'res-room': { x: 46, y: 66, scale: 1.18, posture: 'chair' },
  'qa-room': { x: 50, y: 66, scale: 1.2, posture: 'chair' },
};

const MEETING_SEATS: SeatSpot[] = [
  { x: 50, y: 49, scale: 1.06, posture: 'meeting' },
  { x: 32, y: 54, scale: 1.08, posture: 'meeting' },
  { x: 68, y: 54, scale: 1.08, posture: 'meeting' },
  { x: 36, y: 73, scale: 1.16, posture: 'meeting' },
  { x: 64, y: 73, scale: 1.16, posture: 'meeting' },
];

const LOUNGE_SEATS: SeatSpot[] = [
  { x: 60, y: 58, scale: 1.12, posture: 'sofa' },
  { x: 70, y: 62, scale: 1.14, posture: 'sofa' },
  { x: 79, y: 67, scale: 1.15, posture: 'sofa' },
  { x: 64, y: 74, scale: 1.16, posture: 'sofa' },
  { x: 51, y: 56, scale: 1.08, posture: 'sofa' },
];

const TEA_LINES = [
  '🍵 呢壺烏龍茶幾香喎，坐沙發飲啖先～',
  '☕ 頭先 Claude 個架構寫得好靚！',
  '🍵 等緊董事長派新任務，隨時開工！',
  '💬 陣間開會用 Grok 定 Manus 幫手好？',
  '☕ 坐喺茶水廳吹下水最易諗到好點子～',
];

const DESK_IDLE_LINES = [
  '坐喺自己房間整理緊文件～',
  '順手檢查下系統設定與筆記',
  '機械鍵盤已就位，等老闆隨時入房指示！',
];

function getDotColor(state: LobsterAgent['state']): string {
  switch (state) {
    case 'writing':
    case 'executing':
    case 'researching':
      return '#22c55e';
    case 'discussing':
      return '#f59e0b';
    case 'syncing':
      return '#38bdf8';
    case 'error':
      return '#fb7185';
    default:
      return '#60a5fa';
  }
}

export const OfficeCanvas: React.FC<OfficeCanvasProps> = ({
  agents,
  activeRoom,
  selectedAgentId,
  isRunning = false,
  onChangeRoom,
  onSelectAgent,
  onOpenMemo,
  onQuickDemo,
}) => {
  const [idleLoungeIds, setIdleLoungeIds] = useState<string[]>([
    'pm-lobster',
    'research-lobster',
  ]);
  const [casualLines, setCasualLines] = useState<Record<string, string>>({
    'pm-lobster': '🍵 喺茶水廳飲緊烏龍茶，等董事長派任務！',
    'research-lobster': '☕ 啱啱查到新技術，同總監吹緊水～',
  });

  // Autonomous idle routine: coworkers naturally rotate between their own private room & Tea Lounge sofa!
  useEffect(() => {
    const timer = setInterval(() => {
      const idleAgents = agents.filter((a) => a.state === 'idle');
      if (idleAgents.length === 0) return;
      const shuffled = [...idleAgents].sort(() => Math.random() - 0.5);
      const chosen = shuffled.slice(0, Math.min(2, shuffled.length)).map((a) => a.id);
      setIdleLoungeIds(chosen);

      const nextLines: Record<string, string> = {};
      idleAgents.forEach((a) => {
        nextLines[a.id] = chosen.includes(a.id)
          ? TEA_LINES[Math.floor(Math.random() * TEA_LINES.length)]
          : DESK_IDLE_LINES[Math.floor(Math.random() * DESK_IDLE_LINES.length)];
      });
      setCasualLines(nextLines);
    }, 6500);
    return () => clearInterval(timer);
  }, [agents]);

  // Real-time room location of every AI
  const agentRoomMap = useMemo(() => {
    const map: Record<string, Exclude<DedicatedRoomId, 'panorama'>> = {};
    agents.forEach((a) => {
      if (a.state === 'discussing') {
        map[a.id] = 'meeting';
      } else if (
        a.state === 'idle' &&
        (idleLoungeIds.includes(a.id) ||
          a.bubbleText.includes('沙發') ||
          a.bubbleText.includes('茶'))
      ) {
        map[a.id] = 'lounge';
      } else {
        map[a.id] = AGENT_PRIVATE_ROOM[a.id] ?? 'pm-room';
      }
    });
    return map;
  }, [agents, idleLoungeIds]);

  const meetingCount = agents.filter((a) => agentRoomMap[a.id] === 'meeting').length;

  // Auto-enter Conference Meeting Room when a team task starts!
  useEffect(() => {
    if (isRunning && meetingCount >= 3) {
      onChangeRoom('meeting');
    }
  }, [isRunning, meetingCount, onChangeRoom]);

  const activeDoorplate = HQ_DOORPLATES.find((d) => d.roomId === activeRoom);
  const roomOwnerAgent = activeDoorplate?.ownerAgentId
    ? agents.find((a) => a.id === activeDoorplate.ownerAgentId)
    : undefined;

  // Determine which dolls appear inside the currently viewed dedicated 3D room
  const occupantsInRoom = useMemo(() => {
    if (activeRoom === 'panorama') return [];
    const present = agents.filter((a) => agentRoomMap[a.id] === activeRoom);
    if (activeRoom === 'meeting') {
      return present.map((agent, idx) => ({
        agent,
        spot: MEETING_SEATS[idx % MEETING_SEATS.length],
      }));
    }
    if (activeRoom === 'lounge') {
      return present.map((agent, idx) => ({
        agent,
        spot: LOUNGE_SEATS[idx % LOUNGE_SEATS.length],
      }));
    }
    const seat = PRIVATE_ROOM_SEAT[activeRoom] ?? { x: 50, y: 65, scale: 1.18, posture: 'chair' as const };
    return present.map((agent) => ({ agent, spot: seat }));
  }, [activeRoom, agents, agentRoomMap]);

  return (
    <div className="relative w-full aspect-[3/2] rounded-3xl overflow-hidden border border-indigo-400/35 bg-[#0b0f1e] hq-stage-shadow select-none">
      {/* 3D Scene Image (Either HQ Panorama or 1 of the 7 Dedicated Full-Screen 3D Rooms!) */}
      <img
        key={activeRoom}
        src={ROOM_SCENES[activeRoom]}
        alt={ROOM_NAME_MAP[activeRoom]}
        draggable={false}
        className="w-full h-full object-cover object-center pointer-events-none transition-all duration-500"
      />

      {/* Nocturnal atmospheric vignette */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090c18]/78 via-transparent to-[#090c18]/65" />

      {/* Top Overlay Header Bar */}
      <div className="absolute top-2.5 left-2.5 right-2.5 z-30 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {activeRoom !== 'panorama' ? (
            <button
              type="button"
              onClick={() => onChangeRoom('panorama')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/30 hover:bg-indigo-500/45 border border-sky-400/60 text-white text-xs font-extrabold shadow-lg transition-transform hover:scale-105"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>返回總部全景</span>
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-xl glass-panel border border-indigo-400/45 text-xs font-extrabold text-white shadow">
              🏢 總部 3D 全景 · 點任意發光門牌進入獨立房間
            </span>
          )}

          {activeRoom !== 'panorama' && (
            <span className="hidden sm:inline px-2.5 py-1 rounded-xl glass-panel border border-white/15 text-xs font-bold text-slate-100">
              {ROOM_NAME_MAP[activeRoom]}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {onQuickDemo && (
            <button
              type="button"
              onClick={onQuickDemo}
              disabled={isRunning}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-100 text-xs font-bold disabled:opacity-50"
            >
              <Play className="w-3 h-3" />
              <span>{isRunning ? '會議開發中' : '召集開會'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMemo}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl glass-panel border border-amber-400/45 text-amber-200 text-xs font-bold hover:scale-105 transition-transform"
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">昨日小記</span>
          </button>
        </div>
      </div>

      {/* === MODE A: 3D HQ PANORAMA WITH 7 SPATIALLY POSITIONED GLOWING DOORPLATE BUTTONS === */}
      {activeRoom === 'panorama' &&
        HQ_DOORPLATES.map((dp) => {
          const owner = dp.ownerAgentId
            ? agents.find((a) => a.id === dp.ownerAgentId)
            : undefined;
          const occupantsHere = agents.filter((a) => agentRoomMap[a.id] === dp.roomId);
          const ownerHere = owner ? agentRoomMap[owner.id] === dp.roomId : false;
          const ownerCurrentRoom = owner ? agentRoomMap[owner.id] : undefined;
          const isMeetingLive = dp.roomId === 'meeting' && occupantsHere.length > 0;

          return (
            <button
              key={dp.roomId}
              type="button"
              onClick={() => {
                if (dp.ownerAgentId) onSelectAgent(dp.ownerAgentId);
                onChangeRoom(dp.roomId);
              }}
              style={{
                left: `${dp.x}%`,
                top: `${dp.y}%`,
                borderColor: isMeetingLive ? '#f59e0b' : dp.accent,
                boxShadow: isMeetingLive
                  ? '0 0 22px rgba(245,158,11,0.75)'
                  : `0 0 16px ${dp.accent}55`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 px-2.5 py-1.5 rounded-2xl border-[1.5px] bg-[#0a1022]/90 hover:bg-[#131c3a] backdrop-blur-md transition-all hover:scale-110 active:scale-95 flex items-center gap-2 text-left max-w-[155px] sm:max-w-[205px] ${
                isMeetingLive ? 'animate-pulse' : ''
              }`}
            >
              {owner ? (
                <img
                  src={AGENT_AVATARS[owner.id]}
                  alt={owner.name}
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover border shrink-0"
                  style={{ borderColor: dp.accent }}
                />
              ) : (
                <span
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-sm border shrink-0 bg-slate-900"
                  style={{ borderColor: dp.accent }}
                >
                  {dp.roomId === 'meeting' ? '🗣️' : '☕'}
                </span>
              )}

              <div className="min-w-0">
                <div
                  style={{ color: dp.accent }}
                  className="text-[10px] sm:text-xs font-extrabold truncate leading-tight"
                >
                  {dp.label}
                </div>
                <div className="text-[9px] sm:text-[10px] text-slate-200 truncate flex items-center gap-1 mt-0.5">
                  {owner ? (
                    ownerHere ? (
                      <>
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: getDotColor(owner.state) }}
                        />
                        <span>{STATE_META[owner.state].label} · 點擊入房</span>
                      </>
                    ) : (
                      <span className="text-amber-300">
                        📍 在{ROOM_NAME_MAP[ownerCurrentRoom ?? 'lounge'].replace(/^.+?\s/, '')}
                      </span>
                    )
                  ) : (
                    <span>
                      {occupantsHere.length > 0
                        ? `● ${occupantsHere.length} 位在內 · 點擊進入`
                        : '目前空置 · 點擊巡視'}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}

      {/* === MODE B: INSIDE A DEDICATED 3D ROOM === */}
      {activeRoom !== 'panorama' && (
        <>
          {/* Steaming Teacups prop inside Tea Lounge */}
          {activeRoom === 'lounge' && (
            <div
              style={{ left: '52%', top: '65%' }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center gap-2"
            >
              <div className="relative flex flex-col items-center">
                <span className="absolute -top-3 text-xs text-white/90 anim-steam">~</span>
                <span className="text-base drop-shadow">🍵</span>
              </div>
              <div className="relative flex flex-col items-center">
                <span
                  style={{ animationDelay: '0.85s' }}
                  className="absolute -top-3 text-xs text-white/90 anim-steam"
                >
                  ~
                </span>
                <span className="text-base drop-shadow">☕</span>
              </div>
            </div>
          )}

          {/* Hologram glow in active Meeting Room */}
          {activeRoom === 'meeting' && occupantsInRoom.length > 0 && (
            <div
              style={{ left: '50%', top: '60%' }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-56 h-24 rounded-full bg-purple-500/35 blur-2xl holo-pulse"
            />
          )}

          {/* Real-Time Tracking Empty Room Card + 1-Click "跟過去" Button! */}
          {occupantsInRoom.length === 0 && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-4">
              <div className="px-4 py-3.5 rounded-2xl glass-panel border border-indigo-400/40 text-center space-y-2.5 shadow-2xl max-w-xs">
                {roomOwnerAgent ? (
                  <>
                    <div className="flex items-center justify-center gap-2">
                      <img
                        src={AGENT_AVATARS[roomOwnerAgent.id]}
                        alt={roomOwnerAgent.name}
                        className="w-9 h-9 rounded-full object-cover border-2"
                        style={{ borderColor: roomOwnerAgent.color }}
                      />
                      <div className="text-left">
                        <div className="text-xs font-extrabold text-white">
                          {roomOwnerAgent.name} 暫時唔喺房
                        </div>
                        <div className="text-[11px] text-amber-300">
                          剛去咗「{ROOM_NAME_MAP[agentRoomMap[roomOwnerAgent.id]]}」
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeRoom(agentRoomMap[roomOwnerAgent.id])}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-110 text-white text-xs font-bold shadow"
                    >
                      <span>跟過去「{ROOM_NAME_MAP[agentRoomMap[roomOwnerAgent.id]]}」搵佢</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-xs sm:text-sm font-bold text-amber-200">
                      {activeRoom === 'meeting'
                        ? '🗣️ 圓桌會議室目前空置中'
                        : '☕ 茶水沙發廳目前空置中'}
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {activeRoom === 'meeting'
                        ? '平時 AI 會在各自獨立房或茶水廳；按「召集開會」或派發任務時，全員會立即進來圍坐討論！'
                        : '大家暫時都在各自房間工作或開會，稍後閒置就會自動回來飲茶傾計。'}
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          {/* LAYER 1: Seated 3D Chibi Figurines (z-10..24 — ALWAYS strictly behind all text labels!) */}
          {occupantsInRoom.map(({ agent, spot }) => {
            const chibiUrl = AGENT_CHIBIS[agent.id];
            const isSelected = selectedAgentId === agent.id;
            const isTyping =
              spot.posture === 'chair' &&
              (agent.state === 'writing' ||
                agent.state === 'researching' ||
                agent.state === 'executing');

            const animClass =
              agent.state === 'error'
                ? 'anim-bug'
                : agent.state === 'discussing'
                  ? 'anim-speak'
                  : spot.posture === 'sofa'
                    ? 'anim-tea'
                    : isTyping
                      ? 'anim-type'
                      : 'anim-tea';

            return (
              <div
                key={`${agent.id}-doll`}
                style={{
                  left: `${spot.x}%`,
                  top: `${spot.y}%`,
                  zIndex: Math.min(24, Math.max(10, Math.round(spot.y / 4))),
                }}
                onClick={() => onSelectAgent(agent.id)}
                className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-700 ease-in-out cursor-pointer group"
              >
                <div
                  style={{ transform: `scale(${spot.scale})` }}
                  className="relative flex flex-col items-center origin-bottom"
                >
                  <div className={`relative flex flex-col items-center ${animClass}`}>
                    <img
                      src={chibiUrl}
                      alt={agent.name}
                      draggable={false}
                      style={{
                        filter: isSelected
                          ? `drop-shadow(0 0 12px ${agent.color}) drop-shadow(0 10px 10px rgba(0,0,0,0.8))`
                          : 'drop-shadow(0 10px 10px rgba(0,0,0,0.75))',
                      }}
                      className="h-24 sm:h-32 md:h-36 w-auto object-contain"
                    />
                    {isTyping && (
                      <span className="absolute -right-2 top-5 px-1.5 py-0.5 rounded-lg bg-emerald-950/90 border border-emerald-400/60 text-emerald-300 text-[10px] font-mono font-bold shadow animate-bounce">
                        &lt;/&gt;
                      </span>
                    )}
                    {spot.posture === 'sofa' && (
                      <span className="absolute -left-2 bottom-7 text-sm drop-shadow">🍵</span>
                    )}
                    {agent.state === 'error' && (
                      <span className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold shadow animate-bounce">
                        🐛
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      background: isSelected
                        ? `radial-gradient(ellipse at center, ${agent.color}cc 0%, rgba(0,0,0,0.65) 58%, transparent 80%)`
                        : 'radial-gradient(ellipse at center, rgba(0,0,0,0.72) 0%, transparent 72%)',
                    }}
                    className="w-16 sm:w-20 h-3 -mt-2 rounded-full"
                  />
                </div>
              </div>
            );
          })}

          {/* LAYER 2: Dedicated Top Text & Speech Bubbles HUD Layer (z-40 — NEVER occluded by any 3D character!) */}
          {occupantsInRoom.map(({ agent, spot }, idx) => {
            const prov = PROVIDER_SPECS[agent.provider];
            const meta = STATE_META[agent.state];
            const isSelected = selectedAgentId === agent.id;
            const dotColor = getDotColor(agent.state);
            const displayBubble =
              agent.state === 'idle'
                ? casualLines[agent.id] || meta.label
                : agent.bubbleText || meta.label;

            // Place bubbles cleanly above back-row dolls and below front-row dolls so they never collide with heads or top bar!
            const placeBelow = spot.y >= 70 && occupantsInRoom.length > 1;
            const bubbleTop = placeBelow
              ? Math.min(91, spot.y + 16)
              : Math.max(19, spot.y - (occupantsInRoom.length > 1 ? 20 : 25));

            return (
              <div
                key={`${agent.id}-label`}
                style={{
                  left: `${Math.min(84, Math.max(16, spot.x))}%`,
                  top: `${bubbleTop}%`,
                  zIndex: isSelected ? 46 : 40 + idx,
                  borderColor: agent.color,
                  boxShadow: isSelected
                    ? `0 0 18px ${agent.color}99`
                    : `0 0 10px ${agent.color}55`,
                }}
                onClick={() => onSelectAgent(agent.id)}
                className="absolute -translate-x-1/2 -translate-y-1/2 min-w-[116px] sm:min-w-[154px] max-w-[168px] sm:max-w-[205px] px-2.5 py-1 rounded-2xl border-[1.5px] bg-[#090e1f]/95 backdrop-blur-md text-center cursor-pointer transition-all hover:scale-105"
              >
                <div
                  style={{ color: agent.color }}
                  className="text-[10px] sm:text-xs font-extrabold truncate leading-tight"
                >
                  {prov?.shortName ?? agent.provider} · {agent.name}
                </div>
                <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] sm:text-[11px] text-slate-100 font-medium leading-tight">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: dotColor, boxShadow: `0 0 6px ${dotColor}` }}
                  />
                  <span className="truncate">{displayBubble}</span>
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
};
