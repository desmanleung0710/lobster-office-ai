import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Cloud,
  CloudOff,
  Download,
  FileCode2,
  FolderKanban,
  LogIn,
  LogOut,
  MessageSquare,
  Pause,
  Play,
  RefreshCw,
  Settings2,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { HQ_DOORPLATES, OfficeCanvas } from './office/OfficeCanvas';
import { GroupChatPanel } from './components/GroupChatPanel';
import { TaskAndFilesPanel } from './components/TaskAndFilesPanel';
import { AccountSetupModal } from './components/AccountSetupModal';
import { DailyMemoModal } from './components/DailyMemoModal';
import { InstallPwaBanner } from './components/InstallPwaBanner';
import { useOfficeStore } from './services/officeStore';
import {
  buildSmartGoogleFreeAssignments,
  exchangeOpenRouterAuthCode,
  hasSavedProviderToken,
} from './services/oauthGoogle';
import {
  AGENT_AVATARS,
  AGENT_PRIVATE_ROOM,
  PROVIDER_API_HOSTS,
  PROVIDER_SPECS,
  STATE_META,
  type AIProviderId,
  type AgentWorkState,
  type DedicatedRoomId,
} from './types/office';

const QUICK_STATES: AgentWorkState[] = [
  'idle',
  'discussing',
  'researching',
  'writing',
  'syncing',
  'error',
];

function formatLiveTime(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}/${day} ${hh}:${mm}`;
}

export function App() {
  const store = useOfficeStore();
  const [goalInput, setGoalInput] = useState(store.project.goal);
  const [activeRoom, setActiveRoom] = useState<DedicatedRoomId>('panorama');
  const [selectedAgentId, setSelectedAgentId] = useState<string>('pm-lobster');
  const [rightTab, setRightTab] = useState<'chat' | 'tasks' | 'files'>('chat');
  const [mobileView, setMobileView] = useState<'office' | 'chat' | 'tasks' | 'files'>('office');
  const [setupOpen, setSetupOpen] = useState(false);
  const [memoOpen, setMemoOpen] = useState(false);
  const [authMsg, setAuthMsg] = useState('');
  const [oauthNotice, setOauthNotice] = useState('');
  const [clockText, setClockText] = useState(() => formatLiveTime(new Date()));
  const handledOAuthCodes = useRef<Set<string>>(new Set());
  const latestStoreRef = useRef(store);
  latestStoreRef.current = store;

  useEffect(() => {
    const t = setInterval(() => setClockText(formatLiveTime(new Date())), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const handleOAuthCode = async (code: string) => {
      if (!code || handledOAuthCodes.current.has(code)) return;
      handledOAuthCodes.current.add(code);
      try {
        const apiKey = await exchangeOpenRouterAuthCode(code);
        const curStore = latestStoreRef.current;
        const nextCreds = {
          ...curStore.credentials,
          openrouter: {
            ...(curStore.credentials.openrouter ?? {}),
            apiKey,
          },
        };
        await curStore.saveAllCredentials(nextCreds);

        const decisions = buildSmartGoogleFreeAssignments(
          curStore.agents,
          nextCreds,
          'free-eco',
        );
        await Promise.all(
          decisions.map((d) => curStore.updateAgentBinding(d.agentId, d.provider, d.model)),
        );

        const nativeCount = decisions.filter((d) => d.source === 'native-token').length;
        const freeCount = decisions.filter((d) => d.source === 'openrouter-free').length;
        const unregistered = ['gemini', 'claude', 'grok', 'grok-bot', 'manus']
          .filter((p) => !hasSavedProviderToken(p as AIProviderId, nextCreds))
          .map((p) => PROVIDER_SPECS[p as AIProviderId].shortName);

        const note =
          `✅ Google 帳號一鍵登入 OpenRouter 成功！已保留 ${nativeCount} 隻專屬 Token AI，並為其餘 ${freeCount} 隻自動套用 :free 免費模型。` +
          (unregistered.length
            ? `（提醒：${unregistered.join('、')} 尚未綁定獨立官網帳號／Key，現已免費代打中，可隨時於下方列表用 Google 註冊升級。）`
            : '');
        setOauthNotice(note);
        setSetupOpen(true);
      } catch (err) {
        setOauthNotice(`❌ Google 授權完成失敗：${err instanceof Error ? err.message : String(err)}`);
        setSetupOpen(true);
      }
    };

    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('code');
    if (urlCode) {
      params.delete('code');
      const cleanedSearch = params.toString();
      const cleanedUrl = `${window.location.pathname}${cleanedSearch ? `?${cleanedSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanedUrl);
      void handleOAuthCode(urlCode);
    }

    const onElectronOAuth = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      if (typeof detail === 'string') {
        void handleOAuthCode(detail);
      }
    };
    window.addEventListener('lobster-oauth-code', onElectronOAuth);
    return () => window.removeEventListener('lobster-oauth-code', onElectronOAuth);
  }, []);

  const privateRoomOwnerId = HQ_DOORPLATES.find((d) => d.roomId === activeRoom)?.ownerAgentId;
  const selectedAgent =
    store.agents.find((a) => a.id === (privateRoomOwnerId ?? selectedAgentId)) ?? store.agents[0];

  const activeProviders = Array.from(new Set(store.agents.map((a) => a.provider)));

  const onSignInClick = async () => {
    setAuthMsg('');
    if (!store.firebaseConfigured) {
      setSetupOpen(true);
      return;
    }
    try {
      await store.handleSignIn();
    } catch (err) {
      setAuthMsg(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#090c18] text-slate-100 pb-16 lg:pb-0">
      {/* Sleek Nocturnal HQ Header (Inspired by Reference Images 1 & 3) */}
      <header className="sticky top-0 z-30 bg-[#0d1122]/90 backdrop-blur-xl border-b border-indigo-400/20 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-extrabold text-base sm:text-lg tracking-tight text-white">
              AI 團隊辦公室
            </h1>
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-mono font-bold">
              LIVE
            </span>
            {/* Connected AI Provider Chips (Inspired by Reference Image 3) */}
            <div className="hidden xl:flex items-center gap-1 ml-1">
              {activeProviders.map((pid) => (
                <span
                  key={pid}
                  className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-mono"
                >
                  {PROVIDER_SPECS[pid]?.shortName ?? pid}
                </span>
              ))}
            </div>
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
            <span>資料更新於 {clockText}（香港／台北時間）</span>
            <span className="hidden sm:inline">•</span>
            {store.syncStatus === 'synced' ? (
              <span className="hidden sm:inline-flex items-center gap-1 text-emerald-400">
                <Cloud className="w-3 h-3" /> 雙端雲端同步中
              </span>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1 text-slate-400">
                <CloudOff className="w-3 h-3" /> 本機模式
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <InstallPwaBanner />

          <button
            type="button"
            onClick={() => setMemoOpen(true)}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs font-semibold"
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span className="hidden md:inline">工作日誌</span>
          </button>

          <button
            type="button"
            onClick={() => setSetupOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-100 text-xs font-semibold"
          >
            <Settings2 className="w-3.5 h-3.5 text-amber-300" />
            <span>Google 登入 / AI 帳號</span>
          </button>

          {store.user ? (
            <button
              type="button"
              onClick={() => void store.handleSignOut()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-slate-200 text-xs"
              title={`已登入 ${store.user.email ?? ''}`}
            >
              <LogOut className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden lg:inline max-w-[90px] truncate">
                {store.user.displayName || store.user.email}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignInClick()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-semibold"
              title="登入 Google 帳號開啟 Windows & Android 即時同步"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">雲端同步</span>
            </button>
          )}
        </div>
      </header>

      {authMsg && (
        <div className="px-4 py-1.5 bg-rose-950/75 border-b border-rose-500/40 text-xs text-rose-200 text-center">
          {authMsg}
        </div>
      )}

      {store.isOtherDeviceRunning && (
        <div className="px-4 py-1.5 bg-sky-950/75 border-b border-sky-500/40 text-xs text-sky-200 text-center">
          🔄 目前由 <strong>{store.project.runnerDeviceLabel}</strong> 驅動 AI 團隊開發中，這台裝置即時同步監工中！
        </div>
      )}

      {/* Chairman Command Bar (Inspired by Reference Image 3/4 "交給團隊做成專案") */}
      <section className="px-3 sm:px-5 pt-3 pb-2">
        <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1">
            <Sparkles className="w-4 h-4 text-sky-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
              placeholder="輸入專案目標交給 5 位 AI 團隊自主開會與開發..."
              className="w-full bg-[#12172a] border border-indigo-400/30 focus:border-sky-400 rounded-2xl pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {store.isRunning ? (
              <button
                type="button"
                onClick={store.pauseWorkflow}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold shadow-lg shadow-amber-500/20"
              >
                <Pause className="w-4 h-4" />
                <span>暫停專案</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void store.startProject(goalInput)}
                disabled={!goalInput.trim()}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-2xl bg-gradient-to-r from-indigo-500 via-purple-500 to-rose-500 hover:brightness-110 disabled:opacity-40 text-white text-xs sm:text-sm font-bold shadow-lg shadow-purple-500/25 transition-all"
              >
                <Play className="w-4 h-4" />
                <span>交給團隊做成專案</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void store.exportWorkspaceZip()}
              disabled={store.artifacts.length === 0 && store.messages.length <= 1}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[#13192e] hover:bg-[#1a223d] disabled:opacity-40 border border-indigo-400/25 text-slate-200 text-xs font-semibold"
              title="打包下載全部程式碼與會議紀錄 ZIP"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span className="hidden md:inline">匯出 ZIP</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Responsive Dual Workspace */}
      <main className="flex-1 px-3 sm:px-5 pb-4 min-h-0">
        <div className="max-w-[1600px] mx-auto h-full grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: 2.5D Nano Banana HQ Stage + Bottom AI Portrait Dock (Always visible on desktop, active on mobile 'office' tab) */}
          <div
            className={`lg:col-span-7 flex-col gap-3 ${
              mobileView === 'office' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <OfficeCanvas
              agents={store.agents}
              activeRoom={activeRoom}
              selectedAgentId={selectedAgentId}
              isRunning={store.isRunning}
              projectGoal={store.project.goal}
              tasks={store.tasks}
              onChangeRoom={(r) => setActiveRoom(r)}
              onSelectAgent={(id) => setSelectedAgentId(id)}
              onOpenMemo={() => setMemoOpen(true)}
              onQuickDemo={() => void store.startProject(goalInput)}
              onCommandAgentRoom={(agentId, nextState, bubbleText) =>
                void store.setAgentManualState(agentId, nextState, bubbleText)
              }
            />

            {/* Signature Bottom Horizontal AI Portrait Dock (Click any AI portrait -> enters their private 3D room!) */}
            <div className="grid grid-cols-5 gap-2">
              {store.agents.map((agent) => {
                const avatar = AGENT_AVATARS[agent.id];
                const prov = PROVIDER_SPECS[agent.provider];
                const meta = STATE_META[agent.state];
                const isSelected = selectedAgent.id === agent.id;
                const dotColor =
                  agent.state === 'error'
                    ? '#fb7185'
                    : agent.state === 'idle'
                      ? '#60a5fa'
                      : '#22c55e';

                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => {
                      setSelectedAgentId(agent.id);
                      const priv = AGENT_PRIVATE_ROOM[agent.id];
                      if (priv) setActiveRoom(priv);
                    }}
                    style={{
                      borderColor: isSelected ? agent.color : 'rgba(148,163,184,0.18)',
                      boxShadow: isSelected ? `0 0 18px ${agent.color}40` : 'none',
                    }}
                    className={`rounded-2xl p-2 sm:p-2.5 border bg-[#111629]/90 hover:bg-[#171e36] transition-all flex flex-col items-center text-center gap-1.5 ${
                      isSelected ? 'scale-[1.02]' : ''
                    }`}
                  >
                    <div className="relative">
                      <img
                        src={avatar}
                        alt={agent.name}
                        className="w-11 h-11 sm:w-14 sm:h-14 rounded-full object-cover border-2"
                        style={{ borderColor: `${agent.color}aa` }}
                      />
                      <span
                        className="w-3 h-3 rounded-full border-2 border-[#111629] absolute bottom-0 right-0"
                        style={{
                          backgroundColor: dotColor,
                          boxShadow: `0 0 6px ${dotColor}`,
                        }}
                      />
                    </div>
                    <div className="min-w-0 w-full">
                      <div className="text-[11px] sm:text-xs font-bold text-white truncate">
                        {prov?.shortName ?? agent.provider}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {meta.label}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected AI Inspector & Quick Model/Action Bar */}
            {selectedAgent && (
              <div className="rounded-2xl glass-panel border border-indigo-400/20 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={AGENT_AVATARS[selectedAgent.id]}
                      alt={selectedAgent.name}
                      className="w-10 h-10 rounded-xl object-cover border"
                      style={{ borderColor: selectedAgent.color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-white">
                          {selectedAgent.name}
                        </span>
                        <span className="text-xs text-slate-400">{selectedAgent.title}</span>
                      </div>
                      <p className="text-xs text-slate-300 truncate max-w-[260px] sm:max-w-[360px]">
                        {STATE_META[selectedAgent.state].emoji} {selectedAgent.bubbleText}
                      </p>
                      <p className="text-[10px] font-mono text-emerald-300/90 truncate max-w-[260px] sm:max-w-[380px] mt-0.5">
                        獨立官方端點：{PROVIDER_API_HOSTS[selectedAgent.provider]}
                      </p>
                    </div>
                  </div>

                  {/* Quick inline AI switcher */}
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="切換此 AI 模型"
                      value={selectedAgent.provider}
                      onChange={(e) => {
                        const p = e.target.value as AIProviderId;
                        void store.updateAgentBinding(
                          selectedAgent.id,
                          p,
                          PROVIDER_SPECS[p].defaultModel,
                        );
                      }}
                      className="bg-[#0b0f1e] border border-indigo-400/35 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-400"
                    >
                      {Object.values(PROVIDER_SPECS).map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          {sp.shortName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setSetupOpen(true)}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/35 text-xs text-sky-200 font-semibold"
                    >
                      Key 設定
                    </button>
                  </div>
                </div>

                {/* Manual room & posture trigger strip */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                  <span className="text-[11px] text-slate-400 mr-1">指揮角色去向：</span>
                  {QUICK_STATES.map((st) => {
                    const m = STATE_META[st];
                    const active = selectedAgent.state === st;
                    const customLabel =
                      st === 'idle'
                        ? '☕ 沙發飲茶聊天'
                        : st === 'discussing'
                          ? '🗣️ 走進會議室'
                          : st === 'writing'
                            ? '💻 坐回工位打字'
                            : st === 'syncing'
                              ? '🔄 雲端同步'
                              : `${m.emoji} ${m.label}`;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          void store.setAgentManualState(
                            selectedAgent.id,
                            st,
                            st === 'idle' ? '🍵 喺茶水間沙發飲茶傾計～' : undefined,
                          )
                        }
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                          active
                            ? 'bg-indigo-500/30 border-sky-400 text-white'
                            : 'bg-[#0b0f1e]/80 border-white/10 text-slate-300 hover:border-indigo-400/50'
                        }`}
                      >
                        {customLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Context-Aware Studio Panel (1-on-1 Direct Chat inside Private AI Room vs Group Meeting Chat!) */}
          <div
            className={`lg:col-span-5 flex-col rounded-3xl glass-panel border border-indigo-400/20 overflow-hidden min-h-[420px] lg:h-[calc(100vh-148px)] ${
              mobileView !== 'office' || store.isRunning ? 'flex' : 'flex'
            }`}
          >
            {/* Desktop Panel Tabs */}
            <div className="hidden lg:flex px-2.5 pt-2.5 border-b border-indigo-500/20 items-center gap-1.5 bg-[#0b0f1e]/60">
              <button
                type="button"
                onClick={() => setRightTab('chat')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-t-xl text-xs font-bold border-b-2 transition-colors ${
                  rightTab === 'chat'
                    ? 'border-sky-400 text-sky-200 bg-sky-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>
                  {privateRoomOwnerId ? `1對1 對話 (${selectedAgent.name})` : `會議討論 (${store.messages.length})`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('tasks')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-t-xl text-xs font-bold border-b-2 transition-colors ${
                  rightTab === 'tasks'
                    ? 'border-amber-400 text-amber-200 bg-amber-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>任務 ({store.tasks.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('files')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-t-xl text-xs font-bold border-b-2 transition-colors ${
                  rightTab === 'files'
                    ? 'border-emerald-400 text-emerald-200 bg-emerald-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>程式 ({store.artifacts.length})</span>
              </button>
            </div>

            <div className="flex-1 min-h-0">
              {(mobileView === 'chat' || (mobileView === 'office' && rightTab === 'chat')) && (
                <GroupChatPanel
                  messages={
                    privateRoomOwnerId
                      ? store.messages.filter(
                          (m) =>
                            m.senderId === privateRoomOwnerId ||
                            m.replyTo === privateRoomOwnerId ||
                            m.senderType === 'system',
                        )
                      : store.messages
                  }
                  agents={store.agents}
                  projectTitle={
                    privateRoomOwnerId
                      ? `${selectedAgent.name} · 私人獨立工作室 1 對 1`
                      : store.project.title
                  }
                  round={store.project.round}
                  isRunning={store.isRunning}
                  onSendMessage={(txt) => store.sendHumanMessage(txt, privateRoomOwnerId)}
                />
              )}
              {(mobileView === 'tasks' || (mobileView === 'office' && rightTab === 'tasks')) && (
                <TaskAndFilesPanel
                  mode="tasks"
                  tasks={store.tasks}
                  artifacts={store.artifacts}
                  agents={store.agents}
                  onExportZip={store.exportWorkspaceZip}
                />
              )}
              {(mobileView === 'files' || (mobileView === 'office' && rightTab === 'files')) && (
                <TaskAndFilesPanel
                  mode="files"
                  tasks={store.tasks}
                  artifacts={store.artifacts}
                  agents={store.agents}
                  onExportZip={store.exportWorkspaceZip}
                />
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Native-Style Mobile Bottom Navigation Bar (Inspired by Reference Image 2!) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0d1122]/95 backdrop-blur-xl border-t border-indigo-400/20 px-2 py-1.5 grid grid-cols-5 gap-1">
        <button
          type="button"
          onClick={() => setMobileView('office')}
          className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-semibold transition-colors ${
            mobileView === 'office'
              ? 'bg-rose-500/20 border border-rose-400/40 text-rose-200'
              : 'text-slate-400'
          }`}
        >
          <Building2 className="w-4 h-4 mb-0.5" />
          <span>辦公室</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileView('chat');
            setRightTab('chat');
          }}
          className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-semibold transition-colors ${
            mobileView === 'chat'
              ? 'bg-sky-500/20 border border-sky-400/40 text-sky-200'
              : 'text-slate-400'
          }`}
        >
          <MessageSquare className="w-4 h-4 mb-0.5" />
          <span>討論 ({store.messages.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileView('tasks');
            setRightTab('tasks');
          }}
          className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-semibold transition-colors ${
            mobileView === 'tasks'
              ? 'bg-amber-500/20 border border-amber-400/40 text-amber-200'
              : 'text-slate-400'
          }`}
        >
          <FolderKanban className="w-4 h-4 mb-0.5" />
          <span>任務 ({store.tasks.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileView('files');
            setRightTab('files');
          }}
          className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-semibold transition-colors ${
            mobileView === 'files'
              ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
              : 'text-slate-400'
          }`}
        >
          <FileCode2 className="w-4 h-4 mb-0.5" />
          <span>程式 ({store.artifacts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSetupOpen(true)}
          className="flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-semibold text-indigo-300"
        >
          <RefreshCw className="w-4 h-4 mb-0.5" />
          <span>切換 AI</span>
        </button>
      </nav>

      {/* Modals */}
      <AccountSetupModal
        open={setupOpen}
        agents={store.agents}
        credentials={store.credentials}
        cloudVaultDoc={store.cloudVaultDoc}
        firebaseConfigured={store.firebaseConfigured}
        firebaseProjectId={store.firebaseProjectId}
        isSignedIn={Boolean(store.user)}
        deviceLabel={store.deviceLabel}
        oauthNotice={oauthNotice}
        onClose={() => setSetupOpen(false)}
        onUpdateBinding={store.updateAgentBinding}
        onSaveCredentials={store.saveAllCredentials}
        onUnlockVault={store.unlockCloudVault}
      />

      <DailyMemoModal
        open={memoOpen}
        memos={store.memos}
        onClose={() => setMemoOpen(false)}
      />
    </div>
  );
}

export default App;
