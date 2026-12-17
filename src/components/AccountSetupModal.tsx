import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cloud,
  ExternalLink,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import {
  INTELLIGENCE_TIER_META,
  PROVIDER_SPECS,
  type AIProviderId,
  type IntelligenceTier,
  type LobsterAgent,
  type ProviderCredentialMap,
  type ProviderCredentials,
  type VaultDoc,
} from '../types/office';
import { testProviderConnection, type ProviderTestResult } from '../services/aiProviders';
import {
  loadFirebaseConfig,
  saveRuntimeFirebaseConfig,
  type FirebaseWebConfig,
} from '../services/firebase';
import {
  buildSmartGoogleFreeAssignments,
  hasSavedProviderToken,
  inspectGoogleAccountReadiness,
  startOpenRouterGoogleOAuth,
} from '../services/oauthGoogle';

interface AccountSetupModalProps {
  open: boolean;
  agents: LobsterAgent[];
  credentials: ProviderCredentialMap;
  cloudVaultDoc: VaultDoc | null;
  firebaseConfigured: boolean;
  firebaseProjectId: string;
  isSignedIn: boolean;
  deviceLabel: string;
  oauthNotice?: string;
  onClose: () => void;
  onUpdateBinding: (agentId: string, provider: AIProviderId, model?: string) => Promise<void>;
  onSaveCredentials: (creds: ProviderCredentialMap, syncPin?: string) => Promise<void>;
  onUnlockVault: (pin: string) => Promise<ProviderCredentialMap>;
}

const ORDERED_PROVIDERS: AIProviderId[] = [
  'openrouter',
  'gemini',
  'claude',
  'openai',
  'grok',
  'grok-bot',
  'manus',
  'deepseek',
];

const ALL_SELECTABLE_PROVIDERS: AIProviderId[] = ['demo', ...ORDERED_PROVIDERS];

export const AccountSetupModal: React.FC<AccountSetupModalProps> = ({
  open,
  agents,
  credentials,
  cloudVaultDoc,
  firebaseConfigured,
  firebaseProjectId,
  isSignedIn,
  deviceLabel,
  oauthNotice,
  onClose,
  onUpdateBinding,
  onSaveCredentials,
  onUnlockVault,
}) => {
  const [tab, setTab] = useState<'agents' | 'keys' | 'cloud'>('agents');
  const [draftCreds, setDraftCreds] = useState<ProviderCredentialMap>(credentials);
  const [selectedTier, setSelectedTier] = useState<IntelligenceTier>('free-eco');
  const [oauthStarting, setOauthStarting] = useState(false);
  const [syncPin, setSyncPin] = useState('');
  const [unlockPin, setUnlockPin] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [testResults, setTestResults] = useState<
    Partial<Record<AIProviderId, ProviderTestResult | 'testing'>>
  >({});

  useEffect(() => {
    setDraftCreds(credentials);
  }, [credentials]);

  const readinessItems = useMemo(
    () => inspectGoogleAccountReadiness(draftCreds),
    [draftCreds],
  );
  const hasOpenRouterToken = hasSavedProviderToken('openrouter', draftCreds);

  const existingFb = loadFirebaseConfig();
  const [fbJsonInput, setFbJsonInput] = useState<string>(
    existingFb ? JSON.stringify(existingFb, null, 2) : '',
  );
  const [fbMessage, setFbMessage] = useState('');

  if (!open) return null;

  const updateProviderCred = (
    pid: AIProviderId,
    patch: Partial<ProviderCredentials>,
  ) => {
    setDraftCreds((prev) => ({
      ...prev,
      [pid]: { ...(prev[pid] ?? {}), ...patch },
    }));
  };

  const handleSaveAll = async () => {
    setSaveMessage('');
    try {
      await onSaveCredentials(draftCreds, syncPin.trim() || undefined);
      setSaveMessage(
        syncPin.trim().length >= 4 && isSignedIn
          ? '✅ 已儲存本機並透過 AES-GCM 加密同步到你的雲端保險庫！'
          : '✅ 已安全儲存於本機裝置！',
      );
    } catch (err) {
      setSaveMessage(`❌ ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleUnlock = async () => {
    setSaveMessage('');
    try {
      const unlocked = await onUnlockVault(unlockPin);
      setDraftCreds(unlocked);
      setSaveMessage('✅ 雲端加密金鑰解鎖成功，所有 AI Key 已同步到這台裝置！');
      setUnlockPin('');
    } catch (err) {
      setSaveMessage(`❌ ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleTest = async (pid: AIProviderId) => {
    setTestResults((prev) => ({ ...prev, [pid]: 'testing' }));
    const res = await testProviderConnection(pid, draftCreds);
    setTestResults((prev) => ({ ...prev, [pid]: res }));
  };

  const handleOneClickGoogleOAuth = async () => {
    setOauthStarting(true);
    setSaveMessage('');
    try {
      await startOpenRouterGoogleOAuth();
    } catch (err) {
      setOauthStarting(false);
      setSaveMessage(`❌ 無法啟動 Google OAuth 登入：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const applyTier = async (tier: IntelligenceTier) => {
    setSelectedTier(tier);
    const decisions = buildSmartGoogleFreeAssignments(agents, draftCreds, tier);
    await Promise.all(
      decisions.map((d) => onUpdateBinding(d.agentId, d.provider, d.model)),
    );
    const nativeCount = decisions.filter((d) => d.source === 'native-token').length;
    const freeCount = decisions.filter((d) => d.source === 'openrouter-free').length;
    const meta = INTELLIGENCE_TIER_META[tier];
    setSaveMessage(
      `${meta.emoji} 已套用「${meta.label}」：${nativeCount} 隻保留獨立專屬 Token 直連，${freeCount} 隻由 Google 免費 :free 通道運行。`,
    );
  };

  const applyPreset = async (preset: 'demo' | 'superteam' | 'openrouter' | 'google-free') => {
    if (preset === 'demo') {
      await Promise.all(agents.map((a) => onUpdateBinding(a.id, 'demo', 'lobster-sim-v1')));
    } else if (preset === 'google-free') {
      await applyTier('free-eco');
    } else if (preset === 'openrouter') {
      const map: Record<string, string> = {
        'pm-lobster': 'google/gemini-2.5-flash',
        'arch-lobster': 'anthropic/claude-sonnet-4',
        'coder-lobster': 'anthropic/claude-sonnet-4',
        'research-lobster': 'x-ai/grok-4',
        'qa-lobster': 'openai/gpt-4o',
      };
      await Promise.all(
        agents.map((a) =>
          onUpdateBinding(a.id, 'openrouter', map[a.id] ?? 'google/gemini-2.5-flash'),
        ),
      );
    } else {
      const map: Record<string, [AIProviderId, string]> = {
        'pm-lobster': ['gemini', 'gemini-2.5-flash'],
        'arch-lobster': ['claude', 'claude-sonnet-4-20250514'],
        'coder-lobster': ['grok', 'grok-4.7'],
        'research-lobster': ['grok-bot', 'grok-4.7'],
        'qa-lobster': ['manus', 'manus-1.6'],
      };
      await Promise.all(
        agents.map((a) => {
          const [p, m] = map[a.id] ?? ['gemini', 'gemini-2.5-flash'];
          return onUpdateBinding(a.id, p, m);
        }),
      );
    }
  };

  const handleSaveFirebaseConfig = () => {
    setFbMessage('');
    try {
      const parsed = JSON.parse(fbJsonInput) as Partial<FirebaseWebConfig>;
      if (!parsed.apiKey || !parsed.projectId || !parsed.authDomain || !parsed.appId) {
        throw new Error('JSON 必須包含 apiKey、authDomain、projectId、appId 四個欄位');
      }
      saveRuntimeFirebaseConfig(parsed as FirebaseWebConfig);
      setFbMessage('✅ Firebase 設定已儲存！請點擊下方重新整理頁面以啟用雲端同步。');
    } catch (err) {
      setFbMessage(`❌ 設定格式錯誤：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-[#1a1326] border border-purple-500/40 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 bg-purple-950/50 border-b border-purple-500/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm text-white">
            <Bot className="w-5 h-5 text-rose-400" />
            <span>AI 帳號連接中心與 Google 免費登入</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 pt-2.5 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('agents')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-xl border-b-2 transition-colors whitespace-nowrap ${
              tab === 'agents'
                ? 'border-rose-400 text-rose-300 bg-rose-500/10'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            🦞 1. Google 一鍵登入與智能分級
          </button>
          <button
            type="button"
            onClick={() => setTab('keys')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-xl border-b-2 transition-colors whitespace-nowrap ${
              tab === 'keys'
                ? 'border-sky-400 text-sky-300 bg-sky-500/10'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            🔑 2. 個別 AI 官方 Key 與開戶狀態
          </button>
          <button
            type="button"
            onClick={() => setTab('cloud')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-xl border-b-2 transition-colors whitespace-nowrap ${
              tab === 'cloud'
                ? 'border-emerald-400 text-emerald-300 bg-emerald-500/10'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            ☁️ 3. Firebase 雲端雙端同步
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {oauthNotice && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-100">
              {oauthNotice}
            </div>
          )}

          {tab === 'agents' && (
            <div className="space-y-3">
              {/* Hero One-Click Google OAuth Free Token Center */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-sky-950/60 via-indigo-950/60 to-purple-950/50 border border-sky-400/35 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span>Google 帳號一鍵自動登入 · 免費 Token 中心</span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                      一按透過 Google 登入 OpenRouter（自動回傳免手動貼 Key），凡未設定專屬付費 Token 嘅龍蝦會自動使用 <code className="text-emerald-300">:free</code> 免費模型；遇 429 限流會自動輪替至 <code className="text-sky-300">openrouter/free</code>。
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={oauthStarting}
                    onClick={() => void handleOneClickGoogleOAuth()}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs shadow-lg transition cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {oauthStarting
                        ? '正在前往 Google 授權...'
                        : hasOpenRouterToken
                          ? '重新用 Google 帳號授權'
                          : '用 Google 帳號一鍵登入免費玩'}
                    </span>
                  </button>
                </div>

                {/* Intelligence Tier Selector ("比用戶選擇用咩程度 AI 智能") */}
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="text-[11px] font-semibold text-amber-200 flex items-center justify-between">
                    <span>🎛️ 選擇 AI 智能程度（有獨立 Token 會自動優先直連該 AI）：</span>
                    {hasOpenRouterToken && (
                      <span className="text-[10px] text-emerald-300">● Google 免費通道已連線</span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(['free-eco', 'balanced', 'pro-max'] as IntelligenceTier[]).map((tier) => {
                      const meta = INTELLIGENCE_TIER_META[tier];
                      const active = selectedTier === tier;
                      return (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => void applyTier(tier)}
                          className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'border-amber-300 bg-amber-500/20 text-white shadow'
                              : 'border-white/10 bg-slate-950/60 text-slate-300 hover:border-sky-400/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-xs font-bold">
                            <span>
                              {meta.emoji} {meta.label}
                            </span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/30 text-amber-200">
                              {meta.badge}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1 leading-snug">
                            {meta.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5-AI Google Account Registration & Unregistered Prompt Checklist */}
                <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-200">
                    🔍 5 間 AI 帳號與 Google 註冊狀態提醒（未註冊獨立官網會明確提示）：
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {readinessItems.map((item) => (
                      <div
                        key={item.provider}
                        className={`p-2 rounded-xl border text-[11px] flex flex-col justify-between gap-1 ${
                          item.status === 'native-token'
                            ? 'border-emerald-500/40 bg-emerald-950/25'
                            : item.status === 'openrouter-free'
                              ? 'border-sky-500/35 bg-sky-950/25'
                              : 'border-amber-500/45 bg-amber-950/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-white truncate">{item.label}</span>
                          {item.status === 'native-token' ? (
                            <span className="shrink-0 text-[10px] text-emerald-300 font-semibold">
                              ✅ 獨立 Token
                            </span>
                          ) : item.status === 'openrouter-free' ? (
                            <span className="shrink-0 text-[10px] text-sky-300 font-semibold">
                              🆓 免費代打中
                            </span>
                          ) : (
                            <span className="shrink-0 text-[10px] text-amber-300 font-semibold flex items-center gap-0.5">
                              <AlertTriangle className="w-3 h-3" /> 未有獨立註冊
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-300 leading-snug">{item.message}</div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[9.5px] text-slate-400">{item.ownerRoleLabel}</span>
                          {item.status !== 'native-token' && item.signupUrl && (
                            <div className="flex items-center gap-1.5">
                              <a
                                href={item.signupUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-[10px] text-amber-300 hover:underline"
                              >
                                用 Google 註冊 <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => setTab('keys')}
                                className="text-[10px] text-sky-300 hover:underline cursor-pointer"
                              >
                                填 Key
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="text-xs text-slate-300">
                  亦支援逐隻龍蝦微調專屬大腦或一鍵切換陣容：
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void applyPreset('google-free')}
                    className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-[11px] font-semibold"
                  >
                    🆓 一鍵 Token 優先 + 免費
                  </button>
                  <button
                    type="button"
                    onClick={() => void applyPreset('demo')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold"
                  >
                    一鍵 Demo 體驗
                  </button>
                  <button
                    type="button"
                    onClick={() => void applyPreset('openrouter')}
                    className="px-2.5 py-1 rounded-lg bg-pink-500/20 hover:bg-pink-500/30 border border-pink-400/40 text-pink-200 text-[11px] font-semibold"
                  >
                    OpenRouter 全包陣容
                  </button>
                  <button
                    type="button"
                    onClick={() => void applyPreset('superteam')}
                    className="px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-purple-200 text-[11px] font-semibold"
                  >
                    全明星陣容 (含 Grok & Manus)
                  </button>
                </div>
              </div>

              {saveMessage && (
                <div className="text-xs px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-slate-200">
                  {saveMessage}
                </div>
              )}

              <div className="space-y-2.5">
                {agents.map((agent) => {
                  const spec = PROVIDER_SPECS[agent.provider];
                  const hasKey =
                    !spec.requiresKey || Boolean(draftCreds[agent.provider]?.apiKey?.trim()) ||
                    Boolean(draftCreds[agent.provider]?.customEndpoint?.trim());

                  return (
                    <div
                      key={agent.id}
                      className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-base border border-white/15 shrink-0"
                          style={{ backgroundColor: `${agent.color}33` }}
                        >
                          🦞
                        </span>
                        <div>
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <span>{agent.name}</span>
                            <span className="text-[10px] font-normal text-slate-400">
                              {agent.title}
                            </span>
                          </div>
                          <div className="text-[11px] mt-0.5">
                            {hasKey ? (
                              <span className="text-emerald-400">
                                ● 已就緒（直連 {spec.shortName}）
                              </span>
                            ) : hasOpenRouterToken ? (
                              <span className="text-sky-300">
                                🆓 未綁定 {spec.shortName} Key，將自動轉由 Google 免費通道 (:free) 運作
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setTab('keys')}
                                className="text-amber-300 underline hover:text-amber-200"
                              >
                                尚未填入 {spec.shortName} API Key（可用上方 Google 一鍵免費登入或點此開戶）
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <select
                          value={agent.provider}
                          onChange={(e) => {
                            const nextProv = e.target.value as AIProviderId;
                            void onUpdateBinding(
                              agent.id,
                              nextProv,
                              PROVIDER_SPECS[nextProv].defaultModel,
                            );
                          }}
                          className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-rose-400"
                        >
                          {ALL_SELECTABLE_PROVIDERS.map((pid) => (
                            <option key={pid} value={pid}>
                              {PROVIDER_SPECS[pid].shortName}
                            </option>
                          ))}
                        </select>

                        <select
                          value={agent.model}
                          onChange={(e) => void onUpdateBinding(agent.id, agent.provider, e.target.value)}
                          className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-sky-200 outline-none focus:border-sky-400 min-w-[180px]"
                        >
                          {spec.models.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'keys' && (
            <div className="space-y-3">
              {/* Cloud Vault Unlock Box if user already saved encrypted keys on another device */}
              {cloudVaultDoc?.encryptedVault && (
                <div className="p-3 rounded-xl bg-sky-950/40 border border-sky-500/40 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                  <div className="text-xs text-sky-200 flex items-center gap-2">
                    <Unlock className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>偵測到你的雲端加密 API Key 保險庫！輸入 PIN 碼即可一鍵同步到這台裝置：</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="password"
                      value={unlockPin}
                      onChange={(e) => setUnlockPin(e.target.value)}
                      placeholder="輸入同步 PIN 碼"
                      className="bg-slate-950 border border-sky-500/40 rounded-lg px-2.5 py-1 text-xs text-white w-32 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleUnlock()}
                      className="px-3 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold shrink-0"
                    >
                      解鎖同步
                    </button>
                  </div>
                </div>
              )}

              {/* Provider Cards with Official Registration URLs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ORDERED_PROVIDERS.map((pid) => {
                  const spec = PROVIDER_SPECS[pid];
                  const cred = draftCreds[pid] ?? {};
                  const testState = testResults[pid];

                  return (
                    <div
                      key={pid}
                      className="p-3 rounded-xl bg-slate-900/85 border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: spec.badgeColor }}
                            />
                            <span className="font-bold text-xs text-white">{spec.name}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                            {spec.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <a
                          href={spec.signupUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:text-sky-200 underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>{spec.signupLabel}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleTest(pid)}
                          disabled={testState === 'testing'}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${testState === 'testing' ? 'animate-spin' : ''}`}
                          />
                          <span>測試連線</span>
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="relative">
                          <KeyRound className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                          <input
                            type="password"
                            value={cred.apiKey ?? ''}
                            onChange={(e) => updateProviderCred(pid, { apiKey: e.target.value })}
                            placeholder={`貼上 ${spec.shortName} API Key...`}
                            className="w-full bg-slate-950 border border-slate-700 focus:border-sky-400 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white outline-none"
                          />
                        </div>

                        {pid === 'grok-bot' && (
                          <div className="space-y-1.5 pt-1">
                            <select
                              value={cred.grokBotMode ?? 'responses-tools'}
                              onChange={(e) =>
                                updateProviderCred(pid, {
                                  grokBotMode: e.target.value as 'responses-tools' | 'custom-bot',
                                })
                              }
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-purple-200 outline-none"
                            >
                              <option value="responses-tools">
                                官方 xAI Grok Bot（啟用 Web + X 即時搜尋工具）
                              </option>
                              <option value="custom-bot">自訂 Grok Bot HTTP / Webhook 端點</option>
                            </select>
                            {(cred.grokBotMode === 'custom-bot' || cred.customEndpoint) && (
                              <input
                                type="url"
                                value={cred.customEndpoint ?? ''}
                                onChange={(e) =>
                                  updateProviderCred(pid, { customEndpoint: e.target.value })
                                }
                                placeholder="自訂 Grok Bot API URL（例如 https://your-bot/v1/chat/completions）"
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-white outline-none"
                              />
                            )}
                          </div>
                        )}

                        {pid === 'manus' && (
                          <div className="space-y-1.5 pt-1">
                            <select
                              value={cred.manusProfile ?? 'manus-1.6'}
                              onChange={(e) =>
                                updateProviderCred(pid, {
                                  manusProfile: e.target.value as
                                    | 'manus-1.6'
                                    | 'manus-1.6-lite'
                                    | 'manus-1.6-max',
                                })
                              }
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-teal-200 outline-none"
                            >
                              <option value="manus-1.6">Manus 1.6（標準代理）</option>
                              <option value="manus-1.6-lite">Manus 1.6 Lite（快速）</option>
                              <option value="manus-1.6-max">Manus 1.6 Max（深度執行）</option>
                            </select>
                            <input
                              type="url"
                              value={cred.corsProxyUrl ?? ''}
                              onChange={(e) =>
                                updateProviderCred(pid, { corsProxyUrl: e.target.value })
                              }
                              placeholder="選填 CORS Proxy（如瀏覽器直連 api.manus.ai 遇跨網域限制時使用）"
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-white outline-none"
                            />
                          </div>
                        )}
                      </div>

                      {spec.notes && (
                        <p className="text-[10px] text-slate-500 leading-relaxed">{spec.notes}</p>
                      )}

                      {testState && testState !== 'testing' && (
                        <div
                          className={`p-2 rounded-lg text-[11px] flex items-start gap-1.5 ${
                            testState.ok
                              ? 'bg-emerald-950/60 text-emerald-200 border border-emerald-500/40'
                              : 'bg-rose-950/60 text-rose-200 border border-rose-500/40'
                          }`}
                        >
                          {testState.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                          )}
                          <span className="break-all">
                            {testState.ok
                              ? `連線成功 (${testState.latencyMs}ms)：${testState.message}`
                              : testState.message}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Save + Optional AES-GCM Sync PIN */}
              <div className="p-3.5 rounded-xl bg-purple-950/35 border border-purple-500/40 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-purple-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>儲存金鑰與 Windows ↔ Android 加密同步</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="password"
                      value={syncPin}
                      onChange={(e) => setSyncPin(e.target.value)}
                      placeholder={
                        isSignedIn
                          ? '選填：輸入 4 位以上同步 PIN 碼，將 API Key 端對端加密同步到手機與電腦'
                          : '（登入 Google 雲端帳號後即可啟用 PIN 碼加密雙端同步）'
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveAll()}
                    className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold shrink-0"
                  >
                    儲存全部 AI 設定
                  </button>
                </div>
                {saveMessage && <div className="text-xs text-amber-200">{saveMessage}</div>}
              </div>
            </div>
          )}

          {tab === 'cloud' && (
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Cloud className="w-4 h-4 text-emerald-400" />
                    <span>目前同步狀態：{firebaseConfigured ? `已連結專案 ${firebaseProjectId}` : '本機離線模式'}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[11px]">
                    目前裝置：{deviceLabel}
                  </span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  只要在 Firebase Spark 免費方案開一個專案（免綁信用卡），啟用 Authentication（Google 登入）與 Cloud Firestore，把專案 Web Config 貼在下方，你的 Windows 電腦 App 與 Android 手機 App 就會即時毫秒同步！
                </p>
                <a
                  href="https://console.firebase.google.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>前往 Firebase Console 免費開戶建專案</span>
                </a>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                <label className="block font-semibold text-slate-200">
                  貼上 Firebase Web App 設定 JSON（Project Settings → Your apps → Web）：
                </label>
                <textarea
                  rows={7}
                  value={fbJsonInput}
                  onChange={(e) => setFbJsonInput(e.target.value)}
                  placeholder={`{\n  "apiKey": "AIzaSy...",\n  "authDomain": "your-app.firebaseapp.com",\n  "projectId": "your-app",\n  "storageBucket": "your-app.firebasestorage.app",\n  "messagingSenderId": "123456789",\n  "appId": "1:123456:web:abcdef"\n}`}
                  className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-400 rounded-xl p-3 font-mono text-[11px] text-emerald-200 outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveFirebaseConfig}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                  >
                    儲存 Firebase 設定
                  </button>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                  >
                    重新載入套用同步
                  </button>
                  {firebaseConfigured && (
                    <button
                      type="button"
                      onClick={() => {
                        saveRuntimeFirebaseConfig(null);
                        setFbJsonInput('');
                        setFbMessage('已清除本機 Firebase 覆寫設定，重整後恢復預設。');
                      }}
                      className="px-3 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 text-rose-200 border border-rose-500/40"
                    >
                      清除設定
                    </button>
                  )}
                </div>
                {fbMessage && <div className="text-amber-200 pt-1">{fbMessage}</div>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
