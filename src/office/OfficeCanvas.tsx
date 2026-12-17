import React from 'react';
import { BookOpen, Building2, Play } from 'lucide-react';
import {
  AgentWorkState,
  DedicatedRoomId,
  LobsterAgent,
  OfficeTask,
} from '../types/office';
import { MansionStage } from './MansionStage';
import { MANSION_ROOMS, MansionRoomId } from './mansionGraph';

export interface DoorplateSpec {
  roomId: DedicatedRoomId;
  label: string;
  subtitle: string;
  ownerAgentId?: string;
  accent: string;
}

export const HQ_DOORPLATES: DoorplateSpec[] = (
  Object.values(MANSION_ROOMS) as (typeof MANSION_ROOMS)[MansionRoomId][]
).map((r) => ({
  roomId: r.id,
  label: r.label,
  subtitle: r.subtitle,
  ownerAgentId: r.ownerAgentId,
  accent: r.accent,
}));

export interface OfficeCanvasProps {
  agents: LobsterAgent[];
  activeRoom: DedicatedRoomId;
  selectedAgentId: string | null;
  isRunning?: boolean;
  projectGoal?: string;
  tasks?: OfficeTask[];
  onChangeRoom: (room: DedicatedRoomId) => void;
  onSelectAgent: (agentId: string) => void;
  onOpenMemo: () => void;
  onQuickDemo?: () => void;
  onCommandAgentRoom?: (agentId: string, nextState: AgentWorkState, bubbleText: string) => void;
}

const ROOM_TABS: { id: DedicatedRoomId; label: string; ownerAgentId?: string }[] = [
  { id: 'panorama', label: '🏢 2F/1F 全景剖面' },
  { id: 'pm-room', label: '🦞 CEO 指揮室', ownerAgentId: 'pm-lobster' },
  { id: 'arch-room', label: '🏛 架構設計室', ownerAgentId: 'arch-lobster' },
  { id: 'coder-room', label: '💻 技術研發部', ownerAgentId: 'coder-lobster' },
  { id: 'res-room', label: '🔭 情報調研室', ownerAgentId: 'research-lobster' },
  { id: 'qa-room', label: '🐞 品保除蟲室', ownerAgentId: 'qa-lobster' },
  { id: 'meeting', label: '📽 2F 會議室' },
  { id: 'lounge', label: '🍵 1F 茶水廳' },
];

export const OfficeCanvas: React.FC<OfficeCanvasProps> = ({
  agents,
  activeRoom,
  selectedAgentId,
  isRunning = false,
  projectGoal,
  tasks = [],
  onChangeRoom,
  onSelectAgent,
  onOpenMemo,
  onQuickDemo,
  onCommandAgentRoom,
}) => {
  return (
    <div className="flex flex-col gap-2.5 w-full h-[520px] sm:h-[570px] lg:h-[610px]">
      {/* Dedicated Room Quick-Switch Strip (Always cleanly above the 2.5D mansion) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-400/20 bg-slate-950/85 px-3 py-2 backdrop-blur-md shadow-lg">
        <div className="flex flex-wrap items-center gap-1.5">
          {ROOM_TABS.map((tab) => {
            const isActive = activeRoom === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onChangeRoom(tab.id);
                  if (tab.ownerAgentId) {
                    onSelectAgent(tab.ownerAgentId);
                  }
                }}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-semibold border transition-all cursor-pointer ${
                  isActive
                    ? 'border-amber-400/75 bg-amber-500/20 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.2)]'
                    : 'border-white/10 bg-slate-900/80 text-slate-300 hover:border-indigo-400/45 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {onQuickDemo && !isRunning && (
            <button
              type="button"
              onClick={onQuickDemo}
              className="flex items-center gap-1 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30 transition cursor-pointer"
            >
              <Play className="h-3 w-3" />
              <span>啟動協作</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMemo}
            className="flex items-center gap-1 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/30 transition cursor-pointer"
          >
            <BookOpen className="h-3 w-3" />
            <span>每日小記</span>
          </button>
          <span className="hidden xl:inline-flex items-center gap-1 rounded-xl border border-white/10 bg-slate-900/70 px-2 py-1 text-[10px] text-slate-400">
            <Building2 className="h-3 w-3 text-amber-300" />
            整蠱鄰居物理互動模式
          </span>
        </div>
      </div>

      {/* Main 2-Story Neighbours-from-Hell Style Cutaway Stage */}
      <div className="flex-1 min-h-[430px] w-full">
        <MansionStage
          agents={agents}
          activeRoom={activeRoom}
          selectedAgentId={selectedAgentId}
          isRunning={isRunning}
          projectGoal={projectGoal}
          tasks={tasks}
          onChangeRoom={onChangeRoom}
          onSelectAgent={onSelectAgent}
          onCommandAgentRoom={onCommandAgentRoom}
        />
      </div>
    </div>
  );
};
