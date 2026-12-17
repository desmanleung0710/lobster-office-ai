import React, { useState } from 'react';
import { Bug, CheckCircle2, Clock, Copy, Download, FileCode2, FolderKanban } from 'lucide-react';
import type { LobsterAgent, OfficeTask, ProjectArtifact } from '../types/office';

interface TaskAndFilesPanelProps {
  mode: 'tasks' | 'files';
  tasks: OfficeTask[];
  artifacts: ProjectArtifact[];
  agents: LobsterAgent[];
  onExportZip: () => Promise<void>;
}

const STATUS_BADGE: Record<OfficeTask['status'], { label: string; cls: string }> = {
  todo: { label: '待辦', cls: 'bg-slate-700/60 text-slate-300 border-slate-600' },
  doing: { label: '開發中', cls: 'bg-sky-500/20 text-sky-300 border-sky-400/40' },
  review: { label: '審查中', cls: 'bg-amber-500/20 text-amber-300 border-amber-400/40' },
  bug: { label: '修 Bug 中', cls: 'bg-rose-500/20 text-rose-300 border-rose-400/50' },
  done: { label: '已完成', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40' },
};

export const TaskAndFilesPanel: React.FC<TaskAndFilesPanelProps> = ({
  mode,
  tasks,
  artifacts,
  agents,
  onExportZip,
}) => {
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (mode === 'tasks') {
    if (tasks.length === 0) {
      return (
        <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-400 text-xs space-y-2">
          <FolderKanban className="w-8 h-8 text-slate-600" />
          <p>尚無拆解任務。</p>
          <p className="text-slate-500">按下「開始專案開發」後，紅龍總監會自動在此建立任務看板！</p>
        </div>
      );
    }

    return (
      <div className="h-full overflow-y-auto p-3 space-y-2.5">
        {tasks.map((task) => {
          const assignee = agents.find((a) => a.id === task.assigneeId);
          const badge = STATUS_BADGE[task.status];
          return (
            <div
              key={task.id}
              className="p-3 rounded-xl bg-slate-900/80 border border-slate-700/70 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  {task.status === 'done' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : task.status === 'bug' ? (
                    <Bug className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-sky-400 shrink-0" />
                  )}
                  <span>{task.title}</span>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] border shrink-0 ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
              {task.description && (
                <p className="text-[11px] text-slate-400 leading-relaxed">{task.description}</p>
              )}
              {task.bugNotes && (
                <div className="p-2 rounded-lg bg-rose-950/60 border border-rose-500/40 text-[11px] text-rose-200">
                  🐛 {task.bugNotes}
                </div>
              )}
              <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
                <span>負責人：{assignee ? `🦞 ${assignee.name}` : task.assigneeId}</span>
                <span>{new Date(task.updatedAt).toLocaleTimeString('zh-TW')}</span>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Files / Artifacts view
  const activeFile = artifacts.find((a) => a.id === selectedFileId) ?? artifacts[0] ?? null;

  if (artifacts.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-400 text-xs space-y-2">
        <FileCode2 className="w-8 h-8 text-slate-600" />
        <p>目前尚未產出程式碼檔案。</p>
        <p className="text-slate-500">當架構師與工程師完成工作後，產出的檔案會集中於此並可一鍵下載 ZIP。</p>
      </div>
    );
  }

  const copyContent = async (art: ProjectArtifact) => {
    await navigator.clipboard.writeText(art.content);
    setCopiedId(art.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="p-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {artifacts.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => setSelectedFileId(art.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono whitespace-nowrap border transition-colors ${
                activeFile?.id === art.id
                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              {art.path} <span className="text-[9px] opacity-70">v{art.version}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void onExportZip()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>打包 ZIP</span>
        </button>
      </div>

      {activeFile && (
        <div className="flex-1 flex flex-col min-h-0 p-2.5">
          <div className="flex items-center justify-between mb-1.5 text-[11px] text-slate-400">
            <span className="font-mono text-sky-300">{activeFile.path}</span>
            <button
              type="button"
              onClick={() => void copyContent(activeFile)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
            >
              <Copy className="w-3 h-3" />
              <span>{copiedId === activeFile.id ? '已複製！' : '複製程式碼'}</span>
            </button>
          </div>
          <pre className="flex-1 overflow-auto p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-200 leading-relaxed">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      )}
    </div>
  );
};
