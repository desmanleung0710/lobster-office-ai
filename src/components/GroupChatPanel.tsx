import React, { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, User } from 'lucide-react';
import {
  AGENT_AVATARS,
  PROVIDER_SPECS,
  type AIProviderId,
  type GroupMessage,
  type LobsterAgent,
} from '../types/office';

interface GroupChatPanelProps {
  messages: GroupMessage[];
  agents: LobsterAgent[];
  projectTitle?: string;
  round?: number;
  isRunning: boolean;
  onSendMessage: (content: string) => Promise<void>;
}

function renderFormattedMessage(content: string) {
  const parts = content.split(/(```[\s\S]*?```)/g);
  return parts.map((part, i) => {
    if (part.startsWith('```') && part.endsWith('```')) {
      const inner = part.slice(3, -3);
      const newlineIdx = inner.indexOf('\n');
      const header = newlineIdx >= 0 ? inner.slice(0, newlineIdx).trim() : '';
      const code = newlineIdx >= 0 ? inner.slice(newlineIdx + 1) : inner;
      return (
        <div
          key={i}
          className="my-2 rounded-xl overflow-hidden border border-slate-700/70 bg-[#070a14]"
        >
          {header && (
            <div className="px-3 py-1 bg-slate-900/90 border-b border-slate-800 text-[10px] font-mono text-sky-300">
              {header}
            </div>
          )}
          <pre className="p-2.5 text-[11px] leading-relaxed font-mono text-emerald-200 overflow-x-auto">
            <code>{code}</code>
          </pre>
        </div>
      );
    }

    return (
      <div key={i} className="whitespace-pre-wrap break-words leading-relaxed">
        {part}
      </div>
    );
  });
}

function getActionTag(msg: GroupMessage): { label: string; cls: string } {
  if (msg.senderType === 'human') {
    return { label: '董事長指令', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/50' };
  }
  if (msg.content.includes('[BUG_FOUND]')) {
    return { label: 'BUG 退回', cls: 'bg-rose-500/25 text-rose-200 border-rose-400/60' };
  }
  if (msg.content.includes('[APPROVED]')) {
    return { label: '驗收交付', cls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60' };
  }
  if (msg.content.includes('```')) {
    return { label: '交付產出', cls: 'bg-teal-500/25 text-teal-200 border-teal-400/60' };
  }
  return { label: 'CHAT_REPLY', cls: 'bg-slate-800/90 text-slate-300 border-slate-600/80' };
}

export const GroupChatPanel: React.FC<GroupChatPanelProps> = ({
  messages,
  agents,
  projectTitle,
  round = 0,
  isRunning,
  onSendMessage,
}) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sending) return;
    const text = input;
    setInput('');
    setSending(true);
    try {
      await onSendMessage(text);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Multi-Round Session Header (Inspired by Reference Image 4) */}
      <div className="px-3.5 py-2.5 border-b border-indigo-500/20 bg-[#0d1122]/80 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-100 truncate">
            共同討論第 {Math.max(1, round)} 輪 ｜ {projectTitle || 'AI 團隊實境協作'}
          </div>
          <div className="text-[10px] text-slate-400">
            即時紀錄多 AI 互相討論、架構交接與程式碼交付
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border shrink-0 ${
            isRunning
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 animate-pulse'
              : 'bg-slate-800/80 border-slate-700 text-slate-300'
          }`}
        >
          {isRunning ? '會議進行中' : '隨時可插話'}
        </span>
      </div>

      {/* Neon-Framed Discussion Cards */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {messages.map((msg) => {
          const agent = agents.find((a) => a.id === msg.senderId);
          const isHuman = msg.senderType === 'human';
          const avatarUrl = AGENT_AVATARS[msg.senderId];
          const provSpec = msg.provider
            ? PROVIDER_SPECS[msg.provider as AIProviderId]
            : undefined;
          const borderColor = isHuman
            ? '#fb7185'
            : agent?.color ?? '#38bdf8';
          const tag = getActionTag(msg);

          return (
            <div key={msg.id} className="flex items-start gap-2.5">
              {/* Square/Rounded Cyberpunk Portrait Avatar (Inspired by Reference Image 4) */}
              <div
                style={{ borderColor: `${borderColor}99` }}
                className="w-9 h-9 rounded-xl border bg-[#0d1224] overflow-hidden shrink-0 mt-0.5 flex items-center justify-center shadow"
              >
                {isHuman ? (
                  <User className="w-4 h-4 text-rose-300" />
                ) : avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={msg.senderName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-base">🦞</span>
                )}
              </div>

              {/* Neon-Bordered Message Card */}
              <div
                style={{
                  borderColor: `${borderColor}99`,
                  boxShadow: `inset 0 0 18px ${borderColor}12`,
                }}
                className="flex-1 min-w-0 rounded-xl p-3 border bg-[#101528]/90 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span style={{ color: borderColor }} className="font-extrabold truncate">
                      {provSpec ? `${provSpec.shortName} · ` : ''}
                      {msg.senderName}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${tag.cls}`}
                    >
                      {tag.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 shrink-0">
                    {new Date(msg.createdAt).toLocaleTimeString('zh-TW', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div className="text-slate-200 text-xs leading-relaxed">
                  {renderFormattedMessage(msg.content)}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Human Interjection Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-indigo-500/20 bg-[#0b0f1e]/95 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isRunning
              ? '董事長隨時插話指導（例：改用霓虹紫介面）...'
              : '直接跟 AI 團隊開會討論，或下達修改指示...'
          }
          className="flex-1 bg-[#141a30] border border-indigo-400/30 focus:border-rose-400 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-purple-600 hover:from-rose-400 hover:to-purple-500 disabled:opacity-40 text-white text-xs font-bold transition-all shrink-0 shadow"
        >
          {sending ? <Sparkles className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>發送</span>
        </button>
      </form>
    </div>
  );
};
