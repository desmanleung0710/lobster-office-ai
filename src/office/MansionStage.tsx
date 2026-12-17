import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coffee, Compass, DoorOpen, Monitor, Sparkles, Users } from 'lucide-react';
import {
  AGENT_PRIVATE_ROOM,
  AGENT_SPRITE_FRAMES,
  AgentWorkState,
  DedicatedRoomId,
  LobsterAgent,
  OfficeTask,
  PROVIDER_API_HOSTS,
} from '../types/office';
import {
  LOUNGE_SEAT_XS,
  MANSION_DOORS,
  MANSION_ROOMS,
  MEETING_CHAIR_XS,
  MansionFloor,
  MansionRoomId,
  SpritePose,
  Waypoint,
  computeMansionPath,
  inferFloorFromY,
} from './mansionGraph';

interface AgentSim {
  x: number;
  y: number;
  floor: MansionFloor;
  facingLeft: boolean;
  targetRoom: MansionRoomId;
  targetX: number;
  targetFloor: MansionFloor;
  pathQueue: Waypoint[];
  pose: SpritePose;
  tickCount: number;
  isMoving: boolean;
  idlePhase: 'desk' | 'tea';
  nextSwitchAt: number;
}

export interface MansionStageProps {
  agents: LobsterAgent[];
  activeRoom: DedicatedRoomId;
  selectedAgentId: string | null;
  isRunning?: boolean;
  projectGoal?: string;
  tasks?: OfficeTask[];
  onChangeRoom: (room: DedicatedRoomId) => void;
  onSelectAgent: (agentId: string) => void;
  onCommandAgentRoom?: (agentId: string, nextState: AgentWorkState, bubbleText: string) => void;
}

const ROOM_LIST = Object.values(MANSION_ROOMS);

const PROVIDER_BADGE: Record<string, { label: string; cls: string }> = {
  gemini: { label: 'Gemini', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/35' },
  claude: { label: 'Claude', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/35' },
  grok: { label: 'Grok 4.7', cls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35' },
  'grok-bot': { label: 'Grok Bot', cls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/35' },
  manus: { label: 'Manus', cls: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/35' },
  openai: { label: 'GPT-4o', cls: 'bg-teal-500/20 text-teal-200 border-teal-400/35' },
  openrouter: { label: 'OpenRouter', cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/35' },
  deepseek: { label: 'DeepSeek', cls: 'bg-blue-500/20 text-blue-200 border-blue-400/35' },
  demo: { label: 'Demo', cls: 'bg-slate-500/25 text-slate-200 border-slate-400/35' },
};

const STATE_RING: Record<AgentWorkState, string> = {
  idle: 'border-amber-400/45 bg-slate-950/92 text-amber-100',
  discussing: 'border-sky-400/60 bg-slate-950/94 text-sky-100',
  researching: 'border-cyan-400/60 bg-slate-950/94 text-cyan-100',
  writing: 'border-emerald-400/60 bg-slate-950/94 text-emerald-100',
  executing: 'border-orange-400/60 bg-slate-950/94 text-orange-100',
  syncing: 'border-violet-400/60 bg-slate-950/94 text-violet-100',
  error: 'border-rose-500/75 bg-rose-950/95 text-rose-100',
};

const CUP_COLORS = ['#fb7185', '#fbbf24', '#34d399', '#38bdf8', '#e879f9'];

function getDesiredDestination(
  agent: LobsterAgent,
  agentIndex: number,
  idlePhase: 'desk' | 'tea',
): { room: MansionRoomId; x: number; floor: MansionFloor } {
  const privateRoomId = (AGENT_PRIVATE_ROOM[agent.id] || 'coder-room') as MansionRoomId;
  const privateSpec = MANSION_ROOMS[privateRoomId];

  if (agent.state === 'discussing' || agent.state === 'syncing') {
    return {
      room: 'meeting',
      x: MEETING_CHAIR_XS[agentIndex % MEETING_CHAIR_XS.length],
      floor: 2,
    };
  }

  if (agent.state === 'idle' && idlePhase === 'tea') {
    return {
      room: 'lounge',
      x: LOUNGE_SEAT_XS[agentIndex % LOUNGE_SEAT_XS.length],
      floor: 1,
    };
  }

  return {
    room: privateRoomId,
    x: privateSpec.seatX,
    floor: privateSpec.floor,
  };
}

export const MansionStage: React.FC<MansionStageProps> = ({
  agents,
  activeRoom,
  selectedAgentId,
  isRunning,
  projectGoal,
  tasks = [],
  onChangeRoom,
  onSelectAgent,
  onCommandAgentRoom,
}) => {
  const [sims, setSims] = useState<Record<string, AgentSim>>(() => {
    const init: Record<string, AgentSim> = {};
    agents.forEach((a, idx) => {
      const roomId = (AGENT_PRIVATE_ROOM[a.id] || 'coder-room') as MansionRoomId;
      const spec = MANSION_ROOMS[roomId];
      init[a.id] = {
        x: spec.seatX,
        y: spec.floorY,
        floor: spec.floor,
        facingLeft: false,
        targetRoom: roomId,
        targetX: spec.seatX,
        targetFloor: spec.floor,
        pathQueue: [],
        pose: a.state === 'discussing' ? 'chat' : 'type1',
        tickCount: idx * 3,
        isMoving: false,
        idlePhase: idx === 4 ? 'tea' : 'desk',
        nextSwitchAt: Date.now() + 5500 + idx * 3200,
      };
    });
    return init;
  });

  const [manualOpenDoors, setManualOpenDoors] = useState<Record<string, boolean>>({});
  const [actionToast, setActionToast] = useState<string | null>(null);
  const agentsRef = useRef(agents);
  agentsRef.current = agents;

  // Ensure any dynamically added custom agents also exist in sims
  useEffect(() => {
    setSims((prev) => {
      let changed = false;
      const next = { ...prev };
      agents.forEach((a, idx) => {
        if (!next[a.id]) {
          changed = true;
          const roomId = (AGENT_PRIVATE_ROOM[a.id] || 'coder-room') as MansionRoomId;
          const spec = MANSION_ROOMS[roomId];
          next[a.id] = {
            x: spec.seatX,
            y: spec.floorY,
            floor: spec.floor,
            facingLeft: false,
            targetRoom: roomId,
            targetX: spec.seatX,
            targetFloor: spec.floor,
            pathQueue: [],
            pose: 'type1',
            tickCount: idx * 2,
            isMoving: false,
            idlePhase: 'desk',
            nextSwitchAt: Date.now() + 7000 + idx * 2500,
          };
        }
      });
      return changed ? next : prev;
    });
  }, [agents]);

  // 2.5D Physics, Door & Staircase Loop (60ms tick)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setSims((prev) => {
        const next: Record<string, AgentSim> = {};
        let anyChanged = false;

        agentsRef.current.forEach((agent, idx) => {
          const cur = prev[agent.id];
          if (!cur) return;

          let idlePhase = cur.idlePhase;
          let nextSwitchAt = cur.nextSwitchAt;

          // Natural Neighbours-from-Hell autonomous routine when idle
          if (agent.state === 'idle' && !cur.isMoving && now >= nextSwitchAt) {
            idlePhase = idlePhase === 'desk' ? 'tea' : 'desk';
            nextSwitchAt = now + 9000 + ((idx * 2700 + now) % 6500);
          } else if (agent.state !== 'idle') {
            idlePhase = 'desk';
          }

          const dest = getDesiredDestination(agent, idx, idlePhase);
          let pathQueue = cur.pathQueue;
          let targetRoom = cur.targetRoom;
          let targetX = cur.targetX;
          let targetFloor = cur.targetFloor;

          if (dest.room !== cur.targetRoom || Math.abs(dest.x - cur.targetX) > 0.6) {
            targetRoom = dest.room;
            targetX = dest.x;
            targetFloor = dest.floor;
            pathQueue = computeMansionPath(cur.x, cur.y, dest.x, dest.floor);
          }

          let x = cur.x;
          let y = cur.y;
          let floor = cur.floor;
          let facingLeft = cur.facingLeft;
          let isMoving = false;
          const tickCount = cur.tickCount + 1;

          if (pathQueue.length > 0) {
            isMoving = true;
            const wp = pathQueue[0];
            const dx = wp.x - x;
            const dy = wp.y - y;
            const dist = Math.hypot(dx, dy);
            const speed = wp.isStair ? 0.92 : 1.05;

            if (Math.abs(dx) > 0.08) {
              facingLeft = dx < 0;
            }

            if (dist <= speed) {
              x = wp.x;
              y = wp.y;
              floor = wp.floor;
              pathQueue = pathQueue.slice(1);
              if (pathQueue.length === 0) {
                isMoving = false;
                facingLeft = false;
              }
            } else {
              x += (dx / dist) * speed;
              y += (dy / dist) * speed;
              floor = inferFloorFromY(y);
            }
          } else {
            // Arrived cleanly
            x = targetX;
            y = targetFloor === 2 ? 44 : 92;
            floor = targetFloor;
          }

          let pose: SpritePose = cur.pose;
          if (isMoving) {
            pose = Math.floor(tickCount / 3) % 2 === 0 ? 'walk1' : 'walk2';
          } else if (targetRoom === 'lounge') {
            pose = 'tea';
          } else if (targetRoom === 'meeting') {
            if (agent.state === 'discussing' || agent.state === 'syncing') {
              pose = 'chat';
            } else {
              pose = Math.floor(tickCount / 8) % 2 === 0 ? 'chat' : 'type1';
            }
          } else if (
            agent.state === 'writing' ||
            agent.state === 'researching' ||
            agent.state === 'executing' ||
            agent.state === 'error'
          ) {
            pose = Math.floor(tickCount / 4) % 2 === 0 ? 'type1' : 'type2';
          } else {
            // Calm desk work/idle animation
            pose = Math.floor(tickCount / 9) % 2 === 0 ? 'type1' : 'type2';
          }

          next[agent.id] = {
            x,
            y,
            floor,
            facingLeft,
            targetRoom,
            targetX,
            targetFloor,
            pathQueue,
            pose,
            tickCount,
            isMoving,
            idlePhase,
            nextSwitchAt,
          };
          anyChanged = true;
        });

        return anyChanged ? next : prev;
      });
    }, 60);

    return () => window.clearInterval(timer);
  }, []);

  // Determine which doors are physically pushed open right now by any character nearby
  const openDoorIds = useMemo(() => {
    const set = new Set<string>();
    for (const door of MANSION_DOORS) {
      if (manualOpenDoors[door.id]) {
        set.add(door.id);
        continue;
      }
      for (const a of agents) {
        const sim = sims[a.id];
        if (!sim) continue;
        const simFloor = inferFloorFromY(sim.y);
        if (simFloor === door.floor && Math.abs(sim.x - door.x) < 3.6) {
          set.add(door.id);
          break;
        }
      }
    }
    return set;
  }, [agents, sims, manualOpenDoors]);

  // Helper to show a brief physical-action feedback toast inside the mansion
  const flashToast = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  // Immediately put specified agents into Tea Lounge routine so physical walk/stair/cup pickup starts at once
  const sendAgentsToTea = (agentIds: string[]) => {
    const idSet = new Set(agentIds);
    setSims((prev) => {
      const next = { ...prev };
      agentsRef.current.forEach((a, idx) => {
        if (!idSet.has(a.id) || !next[a.id]) return;
        const targetX = LOUNGE_SEAT_XS[idx % LOUNGE_SEAT_XS.length];
        const cur = next[a.id];
        next[a.id] = {
          ...cur,
          idlePhase: 'tea',
          nextSwitchAt: Date.now() + 24000,
          targetRoom: 'lounge',
          targetX,
          targetFloor: 1,
          pathQueue: computeMansionPath(cur.x, cur.y, targetX, 1),
        };
      });
      return next;
    });
  };

  // Camera zoom transform when clicking into a specific room vs 2-story panorama
  const cameraStyle = useMemo<React.CSSProperties>(() => {
    if (activeRoom === 'panorama') {
      return { transform: 'scale(1) translate(0%, 0%)', transformOrigin: '50% 50%' };
    }
    const spec = MANSION_ROOMS[activeRoom as MansionRoomId];
    if (!spec) {
      return { transform: 'scale(1) translate(0%, 0%)', transformOrigin: '50% 50%' };
    }
    const cx = spec.left + spec.width / 2;
    const cy = spec.floor === 2 ? 23.5 : 76.25;
    const scale = spec.width > 28 ? 1.85 : 2.1;
    const maxOffset = 50 - 50 / scale;
    const tx = Math.max(-maxOffset, Math.min(maxOffset, 50 - cx));
    const ty = Math.max(-maxOffset, Math.min(maxOffset, 50 - cy));
    return {
      transform: `scale(${scale}) translate(${tx}%, ${ty}%)`,
      transformOrigin: '50% 50%',
    };
  }, [activeRoom]);

  const activeSpec =
    activeRoom !== 'panorama' ? MANSION_ROOMS[activeRoom as MansionRoomId] : null;

  // Agents currently seated in Tea Lounge holding cups
  const agentsHoldingCups = useMemo(() => {
    const map: Record<string, boolean> = {};
    agents.forEach((a) => {
      const sim = sims[a.id];
      if (sim && !sim.isMoving && sim.targetRoom === 'lounge' && sim.pose === 'tea') {
        map[a.id] = true;
      }
    });
    return map;
  }, [agents, sims]);

  // Helper to check if a private room's occupant is currently working at their desk
  const isOccupantTypingAtDesk = (agentId?: string) => {
    if (!agentId) return false;
    const sim = sims[agentId];
    const roomId = AGENT_PRIVATE_ROOM[agentId];
    return Boolean(sim && !sim.isMoving && sim.targetRoom === roomId);
  };

  // Trigger furniture click command on selected agent (or room owner)
  const handleFurnitureAction = (
    targetAgentId: string | undefined,
    state: AgentWorkState,
    bubble: string,
    toastLabel: string,
  ) => {
    const chosenId = selectedAgentId || targetAgentId || agents[0]?.id;
    if (!chosenId) return;
    onSelectAgent(chosenId);
    onCommandAgentRoom?.(chosenId, state, bubble);
    flashToast(toastLabel);
  };

  const activeTasksCount = tasks.filter((t) => t.status === 'doing' || t.status === 'review').length;
  const doneTasksCount = tasks.filter((t) => t.status === 'done').length;
  const discussingAgents = agents.filter((a) => a.state === 'discussing' || a.state === 'syncing');

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-700/70 bg-[#0b0e18] select-none shadow-2xl">
      {/* Top Floating Breadcrumb Bar (z-50 HUD — never occluded) */}
      <div className="pointer-events-none absolute top-2 left-2 right-2 z-50 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/90 px-3 py-1 text-[11px] text-slate-200 shadow-lg backdrop-blur-md">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-bold tracking-wide text-amber-200">
            龍蝦總部 2.5D 物理互動剖面館
          </span>
          <span className="hidden sm:inline text-slate-400">·</span>
          <span className="hidden sm:inline text-slate-400">
            點擊房間門牌進入單間 / 點擊座椅沙發茶杯指揮 AI 物理互動
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {actionToast && (
            <div className="rounded-full border border-amber-400/50 bg-amber-950/90 px-3 py-1 text-[11px] font-medium text-amber-100 shadow-lg backdrop-blur-md">
              ✨ {actionToast}
            </div>
          )}
          {activeSpec && (
            <button
              onClick={() => onChangeRoom('panorama')}
              className="flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-slate-950/95 px-3 py-1 text-[11px] font-semibold text-amber-200 shadow-lg transition hover:bg-amber-500/20"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>聚焦：{activeSpec.label}</span>
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] text-amber-100">
                返回全景
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Camera-transformable 2-Story Cutaway Building */}
      <div
        className="relative h-full w-full min-h-[450px] transition-transform duration-700 ease-out will-change-transform"
        style={cameraStyle}
      >
        {/* Outer Cutaway Framing */}
        <div className="absolute inset-0 bg-[#0d101b]" />

        {/* ============================================================
            LAYER 1 (z-10): ROOMS, NIGHT WINDOWS, FLOORS, CHAIR BACKS, STAIRCASE & PROJECTOR
            ============================================================ */}
        {ROOM_LIST.map((room) => {
          const is2F = room.floor === 2;
          const isFocused = activeRoom === room.id;
          const occupant = room.ownerAgentId
            ? agents.find((a) => a.id === room.ownerAgentId)
            : undefined;
          const typingHere = isOccupantTypingAtDesk(room.ownerAgentId);

          return (
            <div
              key={room.id}
              style={{
                left: `${room.left}%`,
                width: `${room.width}%`,
                top: is2F ? '0%' : '52.5%',
                height: is2F ? '47%' : '47.5%',
                background: room.wallBg,
              }}
              className={`absolute z-10 overflow-hidden border-r border-slate-950/90 transition-shadow ${
                isFocused ? 'ring-2 ring-inset ring-amber-400/60' : ''
              }`}
            >
              {/* Subtle Architectural Wall Wainscoting & Ceiling Shadow */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-black/45 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-[21%] h-[3px] bg-black/35" />

              {/* Twinkling City Night Window in each office/lounge */}
              {room.id !== 'meeting' && (
                <div
                  className="pointer-events-none absolute top-[17%] right-[12%] h-[30%] w-[24%] rounded-md border-2 border-slate-600/70 bg-gradient-to-b from-[#0a132c] via-[#132046] to-[#1a2954] shadow-inner overflow-hidden"
                  style={{ boxShadow: `inset 0 0 14px ${room.accent}22` }}
                >
                  <div className="absolute top-1.5 left-2 h-1 w-1 rounded-full bg-amber-100/80 animate-pulse" />
                  <div className="absolute top-4 right-3 h-1 w-1 rounded-full bg-sky-200/70" />
                  <div className="absolute bottom-0 inset-x-1 flex items-end gap-0.5 opacity-60">
                    <div className="h-4 w-2 bg-slate-900" />
                    <div className="h-6 w-2.5 bg-slate-950" />
                    <div className="h-3 w-2 bg-slate-900" />
                    <div className="h-5 w-2 bg-slate-950" />
                  </div>
                  <div className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-slate-600/60" />
                  <div className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-slate-600/60" />
                </div>
              )}

              {/* Room-specific Wall Props & Chair Backs (Behind Characters at z-10) */}
              {room.id === 'pm-room' && (
                <>
                  {/* OKR Strategy Frame */}
                  <div className="pointer-events-none absolute top-[20%] left-[12%] rounded border border-rose-400/35 bg-rose-950/55 px-2 py-1 text-[8px] text-rose-200 shadow">
                    <div className="font-bold tracking-wider">CEO OKR</div>
                    <div className="text-[7px] text-rose-300/80">100% 進度推進</div>
                  </div>
                  {/* Executive Leather Chair Back positioned right behind seatX */}
                  <div
                    className="pointer-events-none absolute bottom-[22%] left-1/2 -translate-x-1/2 h-[31%] w-[24%] rounded-t-xl border-2 border-rose-900/80 bg-gradient-to-b from-[#4c1d2c] to-[#2b1019] shadow-lg"
                  >
                    <div className="mx-auto mt-1.5 h-1.5 w-8 rounded-full bg-rose-400/30" />
                  </div>
                </>
              )}

              {room.id === 'arch-room' && (
                <>
                  {/* Blueprint Whiteboard */}
                  <div className="pointer-events-none absolute top-[18%] left-[10%] h-[28%] w-[36%] rounded border border-amber-400/40 bg-[#0d192b]/90 p-1.5 shadow">
                    <div className="text-[7px] font-bold text-amber-300">SYSTEM ARCH</div>
                    <div className="mt-1 flex items-center gap-1">
                      <span className="h-2.5 w-4 rounded-sm border border-amber-400/50 bg-amber-400/15" />
                      <span className="text-[7px] text-amber-200">→</span>
                      <span className="h-2.5 w-4 rounded-sm border border-sky-400/50 bg-sky-400/15" />
                    </div>
                  </div>
                  {/* Drafting Mesh Chair Back */}
                  <div className="pointer-events-none absolute bottom-[22%] left-1/2 -translate-x-1/2 h-[30%] w-[22%] rounded-t-lg border-2 border-amber-700/70 bg-gradient-to-b from-[#3d2e1b] to-[#22190e] shadow-lg" />
                </>
              )}

              {room.id === 'coder-room' && (
                <>
                  {/* Blinking Server Rack */}
                  <div className="pointer-events-none absolute bottom-[22%] left-[8%] h-[52%] w-[18%] rounded-t border border-emerald-500/40 bg-slate-950 p-1 flex flex-col gap-1 shadow-lg">
                    {[0, 1, 2, 3].map((r) => (
                      <div key={r} className="flex items-center justify-between border-b border-slate-800 pb-0.5">
                        <span className="h-1 w-3 rounded bg-slate-700" />
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            typingHere ? 'bg-emerald-400 animate-ping' : 'bg-emerald-500/60'
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                  {/* Gaming Chair Back */}
                  <div className="pointer-events-none absolute bottom-[22%] left-1/2 -translate-x-1/2 h-[31%] w-[24%] rounded-t-xl border-2 border-emerald-600/60 bg-gradient-to-b from-[#13352f] to-[#0a1d1a] shadow-lg" />
                </>
              )}

              {room.id === 'res-room' && (
                <>
                  {/* Knowledge Bookshelf */}
                  <div className="pointer-events-none absolute bottom-[22%] left-[8%] h-[48%] w-[18%] rounded-t border border-sky-700/50 bg-[#1a2234] p-1 flex flex-col justify-between">
                    <div className="flex gap-0.5">
                      <span className="h-3 w-1.5 bg-sky-400/70 rounded-xs" />
                      <span className="h-3 w-1.5 bg-amber-400/70 rounded-xs" />
                      <span className="h-3 w-1.5 bg-emerald-400/70 rounded-xs" />
                    </div>
                    <div className="flex gap-0.5">
                      <span className="h-3 w-2 bg-indigo-400/70 rounded-xs" />
                      <span className="h-3 w-1.5 bg-rose-400/70 rounded-xs" />
                    </div>
                  </div>
                  {/* Swivel Chair Back */}
                  <div className="pointer-events-none absolute bottom-[22%] left-1/2 -translate-x-1/2 h-[30%] w-[24%] rounded-t-xl border-2 border-sky-600/60 bg-gradient-to-b from-[#152d47] to-[#0c1b2c] shadow-lg" />
                </>
              )}

              {room.id === 'qa-room' && (
                <>
                  {/* Bug Corkboard */}
                  <div className="pointer-events-none absolute top-[18%] left-[9%] h-[28%] w-[42%] rounded border border-fuchsia-400/40 bg-[#2a173b]/90 p-1 shadow">
                    <div className="text-[7px] font-bold text-fuchsia-200">QA TARGET</div>
                    <div className="mt-1 flex items-center gap-1">
                      <span className="rounded bg-emerald-500/30 px-1 text-[6px] text-emerald-200">PASS</span>
                      <span className="rounded bg-rose-500/30 px-1 text-[6px] text-rose-200">0 BUGS</span>
                    </div>
                  </div>
                  {/* QA Chair Back */}
                  <div className="pointer-events-none absolute bottom-[22%] left-1/2 -translate-x-1/2 h-[30%] w-[24%] rounded-t-xl border-2 border-fuchsia-600/60 bg-gradient-to-b from-[#3b194d] to-[#200c2b] shadow-lg" />
                </>
              )}

              {/* 2F CONFERENCE ROOM: Live Wall Projector Screen + 5 Conference Chair Backs */}
              {room.id === 'meeting' && (
                <>
                  <div
                    className={`pointer-events-none absolute top-[15%] left-[12%] right-[12%] h-[34%] rounded-lg border-2 ${
                      discussingAgents.length > 0 || isRunning
                        ? 'border-amber-400/80 shadow-[0_0_24px_rgba(251,191,36,0.28)]'
                        : 'border-slate-600/80'
                    } bg-[#091124] p-2 flex flex-col justify-between overflow-hidden`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 text-[8px] font-bold tracking-wide text-amber-300">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            discussingAgents.length > 0 || isRunning
                              ? 'bg-emerald-400 animate-ping'
                              : 'bg-sky-400'
                          }`}
                        />
                        大投影幕 · {discussingAgents.length > 0 || isRunning ? '團隊會議進行中' : '即時專案儀表板'}
                      </span>
                      <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[7px] text-slate-300">
                        任務 {doneTasksCount}/{tasks.length || 5} · 進行中 {activeTasksCount}
                      </span>
                    </div>
                    <div className="truncate text-[10px] font-semibold text-white/95">
                      {projectGoal?.trim() || '點擊會議桌召喚全體龍蝦開會討論任務目標'}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {agents.map((a) => (
                        <span
                          key={a.id}
                          className="rounded px-1 py-0.5 text-[6px] font-medium border border-white/10"
                          style={{ backgroundColor: `${a.color}22`, color: a.color }}
                        >
                          {a.name.slice(0, 2)}:{a.state === 'discussing' ? '發言' : '在線'}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* 5 Conference Chair Backs positioned under MEETING_CHAIR_XS (relative inside 55..87% room) */}
                  {MEETING_CHAIR_XS.map((mx, cIdx) => {
                    const relLeft = ((mx - room.left) / room.width) * 100;
                    return (
                      <div
                        key={cIdx}
                        style={{ left: `${relLeft}%` }}
                        className="pointer-events-none absolute bottom-[22%] -translate-x-1/2 h-[24%] w-[9%] rounded-t-lg border border-amber-500/45 bg-gradient-to-b from-[#253152] to-[#141c33] shadow"
                      />
                    );
                  })}
                </>
              )}

              {/* 1F TEA LOUNGE: Espresso Counter + Wide Plush Sofa Backrest */}
              {room.id === 'lounge' && (
                <>
                  {/* Espresso Machine & Kettle Shelf */}
                  <div className="pointer-events-none absolute bottom-[24%] left-[7%] h-[38%] w-[20%] rounded-t border border-orange-500/40 bg-[#2d1d17] p-1 flex flex-col justify-between">
                    <div className="mx-auto h-3 w-4 rounded-sm bg-slate-300/80 border border-slate-500 relative">
                      <span className="anim-steam absolute -top-2 left-1 h-2 w-2 rounded-full bg-white/40 blur-[1px]" />
                    </div>
                    <div className="text-center text-[6px] text-orange-200/80 font-bold">TEA BAR</div>
                  </div>

                  {/* Warm Wide Sofa Backrest behind Tea Characters */}
                  <div className="pointer-events-none absolute bottom-[21%] left-[22%] right-[10%] h-[29%] rounded-t-2xl border-2 border-amber-700/80 bg-gradient-to-b from-[#7c4327] via-[#5d301b] to-[#3f1f10] shadow-xl">
                    <div className="mx-3 mt-1.5 h-1 rounded-full bg-amber-300/20" />
                  </div>
                </>
              )}

              {/* Wooden Floor Strip along bottom 22% of room */}
              <div className="pointer-events-none wood-floor absolute inset-x-0 bottom-0 h-[22%] border-t-2 border-amber-900/60 shadow-inner" />

              {/* Status indicator light for room occupant */}
              {occupant && (
                <div
                  className="pointer-events-none absolute bottom-1 right-1.5 text-[7px] font-medium opacity-75"
                  style={{ color: room.accent }}
                >
                  {typingHere ? '● 在位工作中' : '○ 暫時離座'}
                </div>
              )}
            </div>
          );
        })}

        {/* 2F ↔ 1F Horizontal Ceiling/Floor Divider Slab */}
        <div
          className="pointer-events-none absolute left-0 right-[13%] z-10 border-y border-amber-700/50 bg-gradient-to-b from-[#33273d] via-[#1c1626] to-[#110d18] shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
          style={{ top: '47%', height: '5.5%' }}
        >
          <div className="flex h-full items-center justify-between px-3 text-[8px] font-bold tracking-widest text-amber-200/55">
            <span>2F 行政與會議樓層</span>
            <span>▲ 樓梯往返 1F / 2F ▼</span>
          </div>
        </div>

        {/* ============================================================
            RIGHT STAIRCASE SHAFT (87%..100%) — Zig-Zag Two-Flight Stairs
            ============================================================ */}
        <div
          className="absolute right-0 top-0 bottom-0 z-10 border-l-2 border-slate-950 bg-gradient-to-b from-[#171b2b] via-[#121624] to-[#0d101b]"
          style={{ left: '87%', width: '13%' }}
        >
          {/* Stair Wall Signs */}
          <div className="pointer-events-none absolute top-[14%] inset-x-1 text-center text-[8px] font-bold text-amber-200/80">
            2F 樓梯口
          </div>
          <div className="pointer-events-none absolute bottom-[5%] inset-x-1 text-center text-[8px] font-bold text-emerald-200/80">
            1F 樓梯口
          </div>

          {/* Middle Turn Landing Platform (y ~ 68%) */}
          <div
            className="pointer-events-none absolute right-0 w-[68%] h-[4%] rounded-l border border-amber-600/50 bg-amber-900/55 shadow"
            style={{ top: '67%' }}
          />

          {/* SVG Diagonal Stair Treads & Handrail connecting STAIR_TOP -> STAIR_MID -> STAIR_BOT */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 200" preserveAspectRatio="none">
            {/* Upper Flight (2F left-ish to Landing right) */}
            <line x1="25" y1="88" x2="88" y2="136" stroke="#b45309" strokeWidth="5" strokeLinecap="round" />
            <line x1="25" y1="74" x2="88" y2="122" stroke="#fcd34d" strokeWidth="1.6" strokeOpacity="0.6" />
            {/* Lower Flight (Landing right back down to 1F left-ish) */}
            <line x1="88" y1="138" x2="25" y2="184" stroke="#92400e" strokeWidth="5" strokeLinecap="round" />
            <line x1="88" y1="124" x2="25" y2="170" stroke="#fcd34d" strokeWidth="1.6" strokeOpacity="0.6" />
            {/* Wood steps ticks */}
            {[0, 1, 2, 3, 4].map((s) => (
              <rect
                key={`u-${s}`}
                x={30 + s * 11}
                y={89 + s * 9}
                width="10"
                height="2.5"
                fill="#fde68a"
                fillOpacity="0.45"
              />
            ))}
            {[0, 1, 2, 3, 4].map((s) => (
              <rect
                key={`l-${s}`}
                x={76 - s * 11}
                y={140 + s * 8.5}
                width="10"
                height="2.5"
                fill="#fde68a"
                fillOpacity="0.45"
              />
            ))}
          </svg>
        </div>

        {/* ============================================================
            LAYER 2 (z-15): 7 HINGED 3D SWINGING DOORS ON ROOM DIVIDERS
            ============================================================ */}
        {MANSION_DOORS.map((door) => {
          const isOpen = openDoorIds.has(door.id);
          const is2F = door.floor === 2;
          return (
            <button
              key={door.id}
              type="button"
              title={isOpen ? '點擊關門' : '點擊開門 / 角色經過自動推開'}
              onClick={() =>
                setManualOpenDoors((prev) => ({ ...prev, [door.id]: !prev[door.id] }))
              }
              style={{
                left: `${door.x}%`,
                top: is2F ? '19%' : '70%',
                height: '24%',
                perspective: '420px',
              }}
              className="group absolute z-[15] w-[3.4%] -translate-x-1/2 cursor-pointer focus:outline-none"
            >
              {/* Doorway Frame & Threshold Spill Glow */}
              <div
                className={`absolute inset-0 rounded-t-md border-x-2 border-t-2 transition-colors ${
                  isOpen
                    ? 'border-amber-300/75 bg-amber-400/20 shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                    : 'border-amber-800/70 bg-black/45'
                }`}
              />
              {/* Swinging 3D Wooden Door Panel */}
              <div
                className="absolute inset-0.5 rounded-t-sm border border-amber-500/60 bg-gradient-to-br from-[#78472a] via-[#5a341d] to-[#3b2010] shadow-md transition-transform duration-300 ease-out"
                style={{
                  transformOrigin: 'left center',
                  transform: isOpen ? 'rotateY(-74deg)' : 'rotateY(0deg)',
                }}
              >
                {/* Frosted Glass Window & Brass Handle */}
                <div className="mx-auto mt-1.5 h-[36%] w-[62%] rounded-xs border border-amber-200/35 bg-sky-200/20" />
                <div className="absolute top-[55%] right-1 h-1.5 w-1.5 rounded-full bg-amber-300 shadow" />
              </div>
              {isOpen && (
                <span className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 rounded bg-amber-500/85 px-1 text-[6px] font-bold text-slate-950 whitespace-nowrap">
                  開門中
                </span>
              )}
            </button>
          );
        })}

        {/* ============================================================
            LAYER 3 (z-20): 3D ANIMATED SPRITE CHARACTERS (WALK / TYPE / TEA / CHAT)
            ============================================================ */}
        {agents.map((agent) => {
          const sim = sims[agent.id];
          if (!sim) return null;
          const frames = AGENT_SPRITE_FRAMES[agent.id] || AGENT_SPRITE_FRAMES['coder-lobster'];
          const spriteSrc = frames[sim.pose];
          const isSelected = selectedAgentId === agent.id;
          const animClass = sim.isMoving
            ? 'anim-walk'
            : sim.pose === 'tea'
              ? 'anim-tea'
              : sim.pose === 'chat'
                ? 'anim-speak'
                : 'anim-type';

          return (
            <div
              key={agent.id}
              onClick={() => onSelectAgent(agent.id)}
              style={{
                left: `${sim.x}%`,
                top: `${sim.y}%`,
                transform: 'translate(-50%, -100%)',
              }}
              className="absolute z-20 cursor-pointer transition-[filter] duration-150"
            >
              {/* Active selection ground halo */}
              {isSelected && (
                <div
                  className="pointer-events-none absolute bottom-0 left-1/2 h-3 w-12 -translate-x-1/2 rounded-full blur-[2px]"
                  style={{ backgroundColor: `${agent.color}70` }}
                />
              )}

              {/* Chibi 3D Figurine (220x240 WebP sprite scaled smoothly to room) */}
              <div
                className={`relative flex flex-col items-center ${animClass}`}
                style={{
                  transform: sim.facingLeft ? 'scaleX(-1)' : 'scaleX(1)',
                }}
              >
                <img
                  src={spriteSrc}
                  alt={agent.name}
                  draggable={false}
                  className={`h-[66px] sm:h-[78px] md:h-[88px] w-auto object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,0.7)] transition-transform ${
                    isSelected ? 'scale-105 brightness-110' : 'hover:scale-105'
                  }`}
                />
              </div>
            </div>
          );
        })}

        {/* ============================================================
            LAYER 4 (z-25): FOREGROUND DESKS, SCROLLING CODE MONITORS, TEA TABLE & CUPS
            ============================================================ */}
        {ROOM_LIST.map((room) => {
          const is2F = room.floor === 2;
          const typingHere = isOccupantTypingAtDesk(room.ownerAgentId);

          if (room.id !== 'meeting' && room.id !== 'lounge') {
            return (
              <button
                key={`desk-${room.id}`}
                type="button"
                title={`點擊${room.label}辦公桌：召喚目前選中 AI 坐低寫程式/處理任務`}
                onClick={() =>
                  handleFurnitureAction(
                    room.ownerAgentId,
                    room.id === 'res-room' ? 'researching' : 'writing',
                    `坐低 ${room.label} 開工處理任務中 💻`,
                    `已指派 AI 行入「${room.label}」開門坐低工作`,
                  )
                }
                style={{
                  left: `${room.left}%`,
                  width: `${room.width}%`,
                  top: is2F ? '0%' : '52.5%',
                  height: is2F ? '47%' : '47.5%',
                }}
                className="group absolute z-[25] cursor-pointer focus:outline-none pointer-events-none"
              >
                {/* Desk Front Surface + Legs placed in front of lower legs of seated character */}
                <div className="pointer-events-auto absolute bottom-[6%] left-1/2 -translate-x-1/2 w-[56%] h-[17%] rounded-t-md border-t-2 border-amber-300/35 bg-gradient-to-b from-[#493226] to-[#261812] shadow-[0_6px_14px_rgba(0,0,0,0.7)] group-hover:ring-2 group-hover:ring-amber-400/70 transition">
                  {/* Desk Knee Drawers */}
                  <div className="flex h-full items-center justify-between px-2 opacity-75">
                    <span className="h-2.5 w-5 rounded-xs border border-amber-200/20 bg-black/25" />
                    <span className="text-[7px] font-bold tracking-wider text-amber-200/70 group-hover:text-amber-200">
                      點擊開工
                    </span>
                    <span className="h-2.5 w-5 rounded-xs border border-amber-200/20 bg-black/25" />
                  </div>

                  {/* Glowing Monitor with Animated Scrolling Code / Charts sitting on the desk */}
                  <div
                    className={`absolute -top-[22px] left-1/2 -translate-x-1/2 h-[22px] w-[36px] rounded-sm border ${
                      typingHere
                        ? 'border-cyan-300/90 shadow-[0_0_14px_rgba(56,189,248,0.55)]'
                        : 'border-slate-500/80'
                    } bg-[#06121e] overflow-hidden p-0.5`}
                  >
                    <div className={`${typingHere ? 'anim-code-scroll' : ''} flex flex-col gap-0.5`}>
                      <div className="h-0.5 w-5 rounded bg-emerald-400/90" />
                      <div className="h-0.5 w-3 rounded bg-amber-300/90" />
                      <div className="h-0.5 w-6 rounded bg-sky-400/90" />
                      <div className="h-0.5 w-4 rounded bg-fuchsia-400/90" />
                      <div className="h-0.5 w-5 rounded bg-emerald-400/90" />
                      <div className="h-0.5 w-3 rounded bg-amber-300/90" />
                    </div>
                  </div>
                </div>
              </button>
            );
          }

          if (room.id === 'meeting') {
            return (
              <button
                key="desk-meeting"
                type="button"
                title="點擊會議長桌：召集 AI 行入會議室開會討論"
                onClick={() =>
                  handleFurnitureAction(
                    'pm-lobster',
                    'discussing',
                    '行入 2F 會議室開會同步方案 💡',
                    '已召集 AI 開門上 2F 會議室圍坐討論',
                  )
                }
                style={{
                  left: `${room.left}%`,
                  width: `${room.width}%`,
                  top: '0%',
                  height: '47%',
                }}
                className="group absolute z-[25] pointer-events-none focus:outline-none"
              >
                {/* Oval Conference Table Front in front of seated characters */}
                <div className="pointer-events-auto cursor-pointer absolute bottom-[5%] left-[8%] right-[8%] h-[16%] rounded-xl border-t-2 border-amber-300/45 bg-gradient-to-b from-[#3d4d75] via-[#273352] to-[#172036] shadow-[0_8px_18px_rgba(0,0,0,0.75)] group-hover:ring-2 group-hover:ring-amber-400/75 transition flex items-center justify-around px-4">
                  <span className="h-2 w-6 rounded-sm bg-sky-400/40 border border-sky-300/50" />
                  <span className="rounded-full bg-amber-400/20 border border-amber-300/45 px-2 py-0.5 text-[8px] font-bold text-amber-200">
                    <Users className="inline h-2.5 w-2.5 mr-1" />
                    點擊召喚開會
                  </span>
                  <span className="h-2 w-6 rounded-sm bg-emerald-400/40 border border-emerald-300/50" />
                </div>
              </button>
            );
          }

          // Tea Lounge Low Wooden Coffee Table with 5 Pickupable Teacups (z-25)!
          return (
            <button
              key="desk-lounge"
              type="button"
              title="點擊茶水沙發廳茶几：指派目前選中 AI 落樓梯拎杯飲茶休息"
              onClick={() => {
                const chosen = selectedAgentId || agents[0]?.id;
                if (chosen) sendAgentsToTea([chosen]);
                handleFurnitureAction(
                  chosen,
                  'idle',
                  '落 1F 茶水廳沙發拎杯飲茶抖下 🍵',
                  'AI 正在開門落樓梯去茶水廳拎杯飲茶！',
                );
              }}
              style={{
                left: `${room.left}%`,
                width: `${room.width}%`,
                top: '52.5%',
                height: '47.5%',
              }}
              className="group absolute z-[25] pointer-events-none focus:outline-none"
            >
              {/* Foreground Wooden Coffee Table + Physical Cups */}
              <div className="pointer-events-auto cursor-pointer absolute bottom-[5%] left-[12%] right-[12%] h-[16%] rounded-lg border-t-2 border-amber-300/40 bg-gradient-to-b from-[#69432b] to-[#3d2415] shadow-[0_6px_14px_rgba(0,0,0,0.75)] group-hover:ring-2 group-hover:ring-orange-400/75 transition flex items-center justify-around px-2">
                {agents.slice(0, 5).map((a, idx) => {
                  const pickedUp = agentsHoldingCups[a.id];
                  const cupColor = CUP_COLORS[idx % CUP_COLORS.length];
                  return (
                    <div
                      key={a.id}
                      title={pickedUp ? `${a.name} 已拎起茶杯飲用中` : `${a.name} 的茶杯（在杯墊上）`}
                      className="relative flex flex-col items-center justify-end h-5 w-4"
                    >
                      {/* Empty Coaster / Ring always sits on table */}
                      <div className="h-1.5 w-3.5 rounded-full border border-amber-200/45 bg-amber-950/80" />
                      {/* Physical Cup only rendered on coaster when NOT held by character */}
                      {!pickedUp ? (
                        <div className="absolute bottom-1 flex flex-col items-center">
                          <span className="anim-steam text-[6px] leading-none text-white/70">~</span>
                          <div
                            className="h-2.5 w-2.5 rounded-b-sm rounded-t-[1px] border border-white/40 shadow"
                            style={{ backgroundColor: cupColor }}
                          />
                        </div>
                      ) : (
                        <span className="absolute -top-1 text-[5px] text-orange-200/80 whitespace-nowrap">
                          手持
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}

        {/* ============================================================
            LAYER 5 (z-40 & z-50): DEPARTMENT DOORPLATES & NON-OCCLUDED SPEECH BUBBLES
            Always above 3D figurines — characters NEVER cover text!
            ============================================================ */}
        {ROOM_LIST.map((room) => {
          const is2F = room.floor === 2;
          const isFocused = activeRoom === room.id;
          const occupant = room.ownerAgentId
            ? agents.find((a) => a.id === room.ownerAgentId)
            : undefined;
          const badge = occupant ? PROVIDER_BADGE[occupant.provider] || PROVIDER_BADGE.demo : null;

          return (
            <button
              key={`plate-${room.id}`}
              type="button"
              onClick={() => {
                onChangeRoom(isFocused ? 'panorama' : (room.id as DedicatedRoomId));
                if (occupant) onSelectAgent(occupant.id);
              }}
              style={{
                left: `${room.left + 0.8}%`,
                top: is2F ? '2%' : '54.5%',
                maxWidth: `${room.width - 1.6}%`,
              }}
              className={`absolute z-[45] flex items-center gap-1 rounded-lg border px-2 py-0.5 text-left shadow-md backdrop-blur-md transition cursor-pointer ${
                isFocused
                  ? 'border-amber-300 bg-amber-950/90 text-amber-100 ring-1 ring-amber-400/50'
                  : 'border-slate-600/70 bg-slate-950/88 text-slate-100 hover:border-amber-400/60'
              }`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: room.accent }}
              />
              <span className="truncate text-[10px] font-bold tracking-tight">
                {room.label}
              </span>
              {badge && (
                <span className={`hidden md:inline shrink-0 rounded border px-1 py-0 text-[8px] font-medium ${badge.cls}`}>
                  {badge.label}
                </span>
              )}
              {room.id === 'lounge' && <Coffee className="h-2.5 w-2.5 shrink-0 text-orange-300" />}
              {room.id === 'meeting' && <Monitor className="h-2.5 w-2.5 shrink-0 text-amber-300" />}
              {room.ownerAgentId && <DoorOpen className="h-2.5 w-2.5 shrink-0 text-slate-400" />}
            </button>
          );
        })}

        {/* Layer 5 Speech Bubbles (z-50) anchored safely above character heads */}
        {agents.map((agent) => {
          const sim = sims[agent.id];
          if (!sim) return null;
          const isSelected = selectedAgentId === agent.id;
          const stateCls = STATE_RING[agent.state] || STATE_RING.idle;

          // Keep speech bubbles cleanly below top doorplate / ceiling divider and within horizontal edges
          const bubbleTop = sim.floor === 2 ? Math.max(12, sim.y - 25) : Math.max(61, sim.y - 25);
          const bubbleLeft = Math.max(7, Math.min(93, sim.x));

          const displayLine = sim.isMoving
            ? `🚶 前往${MANSION_ROOMS[sim.targetRoom]?.label || '目的地'}...`
            : sim.targetRoom === 'lounge' && sim.pose === 'tea'
              ? '🍵 拎起茶杯飲茶休息中...'
              : agent.bubbleText || '待命中';

          return (
            <div
              key={`hud-${agent.id}`}
              onClick={() => onSelectAgent(agent.id)}
              style={{
                left: `${bubbleLeft}%`,
                top: `${bubbleTop}%`,
                transform: 'translate(-50%, -100%)',
              }}
              className={`absolute z-50 max-w-[140px] cursor-pointer rounded-lg border px-2 py-1 text-[9px] leading-tight shadow-xl backdrop-blur-md transition-all ${stateCls} ${
                isSelected ? 'ring-2 ring-amber-300/80 scale-105' : 'opacity-92 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-1 font-bold">
                <span className="truncate" style={{ color: agent.color }}>
                  {agent.name}
                </span>
                <span className="text-[7px] text-slate-400 shrink-0">
                  {PROVIDER_BADGE[agent.provider]?.label || agent.provider}
                </span>
              </div>
              <div className="mt-0.5 line-clamp-2 text-[8.5px] text-slate-200/95">
                {displayLine}
              </div>
              {/* Downward pointer tail */}
              <div className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-r border-b border-inherit bg-inherit" />
            </div>
          );
        })}
      </div>

      {/* Bottom Interactive Physics Bar (z-50 — never occluded) */}
      <div className="pointer-events-none absolute bottom-2 left-2 right-2 z-50 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/90 px-2.5 py-1 text-[10px] text-slate-300 shadow-lg backdrop-blur-md">
          <Sparkles className="h-3 w-3 text-amber-300" />
          <span>
            獨立 API 引擎：
            {selectedAgentId
              ? (() => {
                  const sel = agents.find((a) => a.id === selectedAgentId);
                  if (!sel) return '全部獨立執行中';
                  return `${sel.name} → ${PROVIDER_API_HOSTS[sel.provider]}`;
                })()
              : '5 間房間 · 5 套獨立 AI API'}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              agents.forEach((a) =>
                onCommandAgentRoom?.(a.id, 'discussing', '全體上 2F 會議室圍坐腦力激盪中！'),
              );
              onChangeRoom('meeting');
              flashToast('已召喚全體 5 隻龍蝦開門上樓開會！');
            }}
            className="rounded-full border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-[10px] font-semibold text-amber-100 shadow hover:bg-amber-500/35 transition"
          >
            🏛 召集全體開會
          </button>
          <button
            type="button"
            onClick={() => {
              sendAgentsToTea(agents.map((a) => a.id));
              agents.forEach((a) =>
                onCommandAgentRoom?.(a.id, 'idle', '落 1F 茶水廳沙發飲茶休息 🍵'),
              );
              onChangeRoom('lounge');
              flashToast('全體開門落樓梯去 1F 茶水廳拎杯飲茶！');
            }}
            className="rounded-full border border-orange-400/60 bg-orange-500/20 px-2.5 py-1 text-[10px] font-semibold text-orange-100 shadow hover:bg-orange-500/35 transition"
          >
            🍵 全體飲茶休息
          </button>
          <button
            type="button"
            onClick={() => {
              agents.forEach((a) =>
                onCommandAgentRoom?.(
                  a.id,
                  a.role === 'researcher' ? 'researching' : 'writing',
                  `返回獨立房間開工 (${a.model})`,
                ),
              );
              onChangeRoom('panorama');
              flashToast('全體返回各自獨立辦公室開工！');
            }}
            className="rounded-full border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-semibold text-emerald-100 shadow hover:bg-emerald-500/35 transition"
          >
            💻 全體返工位寫Code
          </button>
        </div>
      </div>
    </div>
  );
};
