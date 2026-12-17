import React, { useState } from 'react';
import { Calendar, CheckCircle2, StickyNote, X } from 'lucide-react';
import type { DailyMemo } from '../types/office';

interface DailyMemoModalProps {
  open: boolean;
  memos: DailyMemo[];
  onClose: () => void;
}

export const DailyMemoModal: React.FC<DailyMemoModalProps> = ({ open, memos, onClose }) => {
  const [selectedDate, setSelectedDate] = useState<string>(memos[0]?.date ?? '');

  if (!open) return null;

  const active = memos.find((m) => m.date === selectedDate) ?? memos[0];

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="w-full max-w-lg rounded-2xl bg-[#20172e] border border-amber-400/40 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-amber-500/15 border-b border-amber-400/30 flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-200 font-bold text-sm">
            <StickyNote className="w-4 h-4 text-amber-400" />
            <span>📝 龍蝦辦公室「昨日小記」與每日日報</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[75vh] overflow-y-auto">
          {memos.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {memos.map((m) => (
                <button
                  key={m.date}
                  type="button"
                  onClick={() => setSelectedDate(m.date)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border whitespace-nowrap ${
                    active?.date === m.date
                      ? 'bg-amber-400 text-slate-950 border-amber-300 font-bold'
                      : 'bg-slate-900/70 text-slate-300 border-slate-700 hover:border-amber-400/40'
                  }`}
                >
                  <Calendar className="w-3 h-3" />
                  <span>{m.date}</span>
                </button>
              ))}
            </div>
          )}

          {active ? (
            <div className="rounded-xl p-4 bg-amber-100/95 text-slate-900 shadow-inner space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-amber-900/15 pb-2">
                <h3 className="font-bold text-sm text-amber-950">{active.title}</h3>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-300/70 text-amber-950 shrink-0">
                  {active.date}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-amber-950/90 whitespace-pre-wrap">
                {active.summary}
              </p>
              {active.highlights.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold text-amber-900">今日亮點紀錄：</div>
                  {active.highlights.map((h, i) => (
                    <div key={i} className="flex items-start gap-1.5 text-xs text-amber-950">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 mt-0.5 shrink-0" />
                      <span>{h}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="text-[10px] text-amber-900/70 pt-2 border-t border-amber-900/15 flex justify-between">
                <span>累計完成任務：{active.completedCount} 項</span>
                <span>由紅龍總監自動彙整 🦞</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 text-center py-6">尚無日報紀錄</p>
          )}
        </div>
      </div>
    </div>
  );
};
