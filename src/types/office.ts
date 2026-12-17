import type { SpritePose } from '../office/mansionGraph';

export type AIProviderId =
  | 'demo'
  | 'gemini'
  | 'claude'
  | 'openai'
  | 'grok'
  | 'grok-bot'
  | 'manus'
  | 'openrouter'
  | 'deepseek';

export type AgentRole = 'pm' | 'architect' | 'coder' | 'researcher' | 'qa';

export type AgentWorkState =
  | 'idle'
  | 'discussing'
  | 'researching'
  | 'writing'
  | 'executing'
  | 'syncing'
  | 'error';

export type OfficeZone = 'lounge' | 'meeting' | 'desk' | 'server' | 'bug';

export type ProjectPhase =
  | 'idle'
  | 'planning'
  | 'developing'
  | 'reviewing'
  | 'done'
  | 'paused';

export type TaskStatus = 'todo' | 'doing' | 'review' | 'bug' | 'done';

export interface ProviderSpec {
  id: AIProviderId;
  name: string;
  shortName: string;
  badgeColor: string;
  description: string;
  signupUrl: string;
  signupLabel: string;
  requiresKey: boolean;
  supportsCustomEndpoint?: boolean;
  defaultEndpoint?: string;
  defaultModel: string;
  models: { id: string; label: string }[];
  notes?: string;
}

export interface ProviderCredentials {
  apiKey?: string;
  customEndpoint?: string;
  /** Optional CORS proxy prefix for endpoints like Manus API when called from pure browser PWA */
  corsProxyUrl?: string;
  /** Optional Grok Bot mode: 'responses-tools' (xAI server tools) or 'custom-bot' */
  grokBotMode?: 'responses-tools' | 'custom-bot';
  /** Optional Manus agent profile */
  manusProfile?: 'manus-1.6' | 'manus-1.6-lite' | 'manus-1.6-max';
}

export type ProviderCredentialMap = Partial<Record<AIProviderId, ProviderCredentials>>;

export interface AgentBinding {
  provider: AIProviderId;
  model: string;
  enabled: boolean;
}

export interface LobsterAgent {
  id: string;
  name: string;
  role: AgentRole;
  title: string;
  state: AgentWorkState;
  bubbleText: string;
  currentTask: string;
  provider: AIProviderId;
  model: string;
  color: string;
  updatedAt: number;
}

export interface GroupMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  senderType: 'agent' | 'human' | 'system';
  provider: string;
  model: string;
  content: string;
  replyTo: string;
  phase: string;
  createdAt: number;
}

export interface OfficeTask {
  id: string;
  title: string;
  description: string;
  assigneeId: string;
  status: TaskStatus;
  bugNotes: string;
  updatedAt: number;
}

export interface ProjectArtifact {
  id: string;
  path: string;
  language: string;
  content: string;
  authorId: string;
  version: number;
  updatedAt: number;
}

export interface DailyMemo {
  date: string;
  title: string;
  summary: string;
  highlights: string[];
  completedCount: number;
  updatedAt: number;
}

export interface OfficeProject {
  id: string;
  title: string;
  goal: string;
  phase: ProjectPhase;
  round: number;
  maxRounds: number;
  runnerDeviceId: string;
  runnerDeviceLabel: string;
  runnerHeartbeatAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface VaultDoc {
  encryptedVault?: string;
  salt?: string;
  iv?: string;
  syncEnabled: boolean;
  agentBindings: Record<string, AgentBinding>;
  updatedAt: number;
}

export const STATE_META: Record<
  AgentWorkState,
  { label: string; emoji: string; zone: OfficeZone; color: string }
> = {
  idle: { label: '摸魚待命', emoji: '☕', zone: 'lounge', color: '#94a3b8' },
  discussing: { label: '群組開會', emoji: '🗣️', zone: 'meeting', color: '#f59e0b' },
  researching: { label: '技術調研', emoji: '🔍', zone: 'desk', color: '#38bdf8' },
  writing: { label: '瘋狂寫程式', emoji: '💻', zone: 'desk', color: '#34d399' },
  executing: { label: '執行任務', emoji: '⚡', zone: 'desk', color: '#a78bfa' },
  syncing: { label: '雲端同步', emoji: '🔄', zone: 'server', color: '#60a5fa' },
  error: { label: 'Bug 排查中', emoji: '🐛', zone: 'bug', color: '#fb7185' },
};

export const PROVIDER_SPECS: Record<AIProviderId, ProviderSpec> = {
  demo: {
    id: 'demo',
    name: '展示模擬模式（免 Key 立即體驗）',
    shortName: 'Demo 模擬',
    badgeColor: '#10b981',
    description: '無需 API Key，完整模擬 5 隻龍蝦開會、拆任務、寫程式、抓 Bug 並雙端同步。',
    signupUrl: '',
    signupLabel: '免開戶即可使用',
    requiresKey: false,
    defaultModel: 'lobster-sim-v1',
    models: [{ id: 'lobster-sim-v1', label: 'Lobster Demo Engine v1' }],
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini API',
    shortName: 'Gemini',
    badgeColor: '#3b82f6',
    description: '免費額度高、速度快，推薦給「總監龍蝦」與「研究員龍蝦」。',
    signupUrl: 'https://aistudio.google.com/apikey',
    signupLabel: '前往 Google AI Studio 取得 Key',
    requiresKey: true,
    defaultModel: 'gemini-2.5-flash',
    models: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash（快速免費額度高）' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro（強推理）' },
      { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
    ],
  },
  claude: {
    id: 'claude',
    name: 'Anthropic Claude API',
    shortName: 'Claude',
    badgeColor: '#f97316',
    description: '架構設計與寫程式能力極強，推薦給「架構師」與「工程師龍蝦」。',
    signupUrl: 'https://console.anthropic.com/',
    signupLabel: '前往 Anthropic Console 開戶',
    requiresKey: true,
    defaultModel: 'claude-sonnet-4-20250514',
    models: [
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4' },
      { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' },
      { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku（經濟快速）' },
    ],
  },
  openai: {
    id: 'openai',
    name: 'OpenAI Platform (GPT)',
    shortName: 'OpenAI',
    badgeColor: '#22c55e',
    description: '穩定均衡的通用與推理模型，適合「審查員 QA」或「總監龍蝦」。',
    signupUrl: 'https://platform.openai.com/api-keys',
    signupLabel: '前往 OpenAI Platform 取得 Key',
    requiresKey: true,
    defaultModel: 'gpt-4o',
    models: [
      { id: 'gpt-4o', label: 'GPT-4o' },
      { id: 'gpt-4.1', label: 'GPT-4.1' },
      { id: 'gpt-4o-mini', label: 'GPT-4o Mini（高性價比）' },
      { id: 'o3-mini', label: 'o3-mini（邏輯審查強）' },
    ],
  },
  grok: {
    id: 'grok',
    name: 'xAI Grok API',
    shortName: 'Grok',
    badgeColor: '#e2e8f0',
    description: '馬斯克 xAI 旗艦模型（Grok 4.7 / 4.6 / 4.3），擅長程式、推理與即時脈動。',
    signupUrl: 'https://console.x.ai/',
    signupLabel: '前往 xAI Console 取得 Grok Key',
    requiresKey: true,
    defaultEndpoint: 'https://api.x.ai/v1/chat/completions',
    defaultModel: 'grok-4.7',
    models: [
      { id: 'grok-4.7', label: 'Grok 4.7（最新旗艦／程式與 Agent）' },
      { id: 'grok-4.6', label: 'Grok 4.6' },
      { id: 'grok-4.3', label: 'Grok 4.3（1M 長上下文）' },
      { id: 'grok-4.20', label: 'Grok 4.20' },
      { id: 'grok-3-mini', label: 'Grok 3 Mini（輕量快速）' },
    ],
  },
  'grok-bot': {
    id: 'grok-bot',
    name: 'Grok Bot（自主搜尋代理／自訂機器人）',
    shortName: 'Grok Bot',
    badgeColor: '#a855f7',
    description: '支援 xAI Responses API 內建 Web/X 搜尋工具代理，或連接你自架的 Grok Bot Webhook 端點。',
    signupUrl: 'https://console.x.ai/',
    signupLabel: '前往 xAI Console 啟用 Grok Bot Key',
    requiresKey: true,
    supportsCustomEndpoint: true,
    defaultEndpoint: 'https://api.x.ai/v1/responses',
    defaultModel: 'grok-4.7',
    models: [
      { id: 'grok-4.7', label: 'Grok 4.7 Bot（含 Web + X 搜尋）' },
      { id: 'grok-4.20-multi-agent', label: 'Grok 4.20 Multi-Agent Bot' },
      { id: 'custom-grok-bot', label: '自訂 Grok Bot Endpoint' },
    ],
    notes: '可直接填入 xAI API Key 使用官方代理工具，或改填你自己的 Discord/自架 Grok Bot HTTP 介面網址。',
  },
  manus: {
    id: 'manus',
    name: 'Manus AI（自主執行代理）',
    shortName: 'Manus',
    badgeColor: '#14b8a6',
    description: '非同步自主行動型 AI Agent（api.manus.ai），自動拆解長任務、查資料並交付成果。',
    signupUrl: 'https://manus.im/',
    signupLabel: '前往 Manus 官網開通 API Key',
    requiresKey: true,
    supportsCustomEndpoint: true,
    defaultEndpoint: 'https://api.manus.ai/v1/tasks',
    defaultModel: 'manus-1.6',
    models: [
      { id: 'manus-1.6', label: 'Manus 1.6（標準自主代理）' },
      { id: 'manus-1.6-lite', label: 'Manus 1.6 Lite（快速回應）' },
      { id: 'manus-1.6-max', label: 'Manus 1.6 Max（深度執行）' },
    ],
    notes: 'Manus 採非同步任務輪詢機制；若瀏覽器遇到 CORS 限制，可在下方選填自架 CORS Proxy URL。',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter（一鍵 Google 登入 · 支援免費 :free 模型）',
    shortName: 'OpenRouter',
    badgeColor: '#ec4899',
    description: '⭐ 支援一鍵 Google 帳號 OAuth 登入免手動貼 Key！內建多款 $0 免費 (:free) 與自動容錯模型。',
    signupUrl: 'https://openrouter.ai/keys',
    signupLabel: '前往 OpenRouter 取得 Key',
    requiresKey: true,
    defaultModel: 'openrouter/free',
    models: [
      { id: 'openrouter/free', label: '🆓 OpenRouter Free Router（自動輪替可用免費模型）' },
      { id: 'google/gemini-2.0-flash-exp:free', label: '🆓 Gemini 2.0 Flash Exp (Free 免費)' },
      { id: 'deepseek/deepseek-r1:free', label: '🆓 DeepSeek R1 (Free 免費強推理)' },
      { id: 'qwen/qwen3-coder:free', label: '🆓 Qwen3 Coder (Free 免費寫程式)' },
      { id: 'meta-llama/llama-3.3-70b-instruct:free', label: '🆓 Llama 3.3 70B (Free 免費通用)' },
      { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash (via OpenRouter)' },
      { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4 (via OpenRouter)' },
      { id: 'openai/gpt-4o', label: 'GPT-4o (via OpenRouter)' },
      { id: 'x-ai/grok-4', label: 'xAI Grok 4 (via OpenRouter)' },
      { id: 'deepseek/deepseek-r1', label: 'DeepSeek R1 (via OpenRouter)' },
    ],
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek API',
    shortName: 'DeepSeek',
    badgeColor: '#06b6d4',
    description: '超高性價比開源推理與程式模型。',
    signupUrl: 'https://platform.deepseek.com/api_keys',
    signupLabel: '前往 DeepSeek 取得 Key',
    requiresKey: true,
    defaultModel: 'deepseek-chat',
    models: [
      { id: 'deepseek-chat', label: 'DeepSeek V3 (Chat)' },
      { id: 'deepseek-reasoner', label: 'DeepSeek R1 (Reasoner)' },
    ],
  },
};

export type IntelligenceTier = 'free-eco' | 'balanced' | 'pro-max';

export const INTELLIGENCE_TIER_META: Record<
  IntelligenceTier,
  { label: string; emoji: string; badge: string; description: string }
> = {
  'free-eco': {
    label: '免費高 CP (:free)',
    emoji: '🆓',
    badge: '$0 免費優先',
    description: '有專屬 Token 優先直連該 AI；其餘自動使用 OpenRouter :free 零元模型（如遇 429 限流自動輪替）。',
  },
  balanced: {
    label: '均衡智能模式',
    emoji: '⚡',
    badge: '速度與品質平衡',
    description: '有專屬 Token 優先直連均衡主力模型（Flash / Haiku / Grok 4.6），其餘透過 OpenRouter 中階模型執行。',
  },
  'pro-max': {
    label: '旗艦最強推理',
    emoji: '🧠',
    badge: '最高智商模式',
    description: '全力調用各平台頂級旗艦模型（Gemini 2.5 Pro / Claude Sonnet 4 / Grok 4.7 / Manus Max / DeepSeek R1）。',
  },
};

export const DEFAULT_AGENTS: LobsterAgent[] = [
  {
    id: 'pm-lobster',
    name: '紅龍指揮官',
    role: 'pm',
    title: 'PM 總監',
    state: 'idle',
    bubbleText: '待命中，獨立連線 Google Gemini API',
    currentTask: '待命中',
    provider: 'gemini',
    model: 'gemini-2.5-flash',
    color: '#fb7185',
    updatedAt: Date.now(),
  },
  {
    id: 'arch-lobster',
    name: '金甲架構師',
    role: 'architect',
    title: '系統架構師',
    state: 'idle',
    bubbleText: '待命中，獨立連線 Anthropic Claude API',
    currentTask: '待命中',
    provider: 'claude',
    model: 'claude-sonnet-4-20250514',
    color: '#f59e0b',
    updatedAt: Date.now(),
  },
  {
    id: 'coder-lobster',
    name: '青螯工程師',
    role: 'coder',
    title: '全端工程師',
    state: 'idle',
    bubbleText: '待命中，獨立連線 xAI Grok 4.7 API',
    currentTask: '待命中',
    provider: 'grok',
    model: 'grok-4.7',
    color: '#34d399',
    updatedAt: Date.now(),
  },
  {
    id: 'research-lobster',
    name: '藍鬚研究員',
    role: 'researcher',
    title: '技術調研員',
    state: 'idle',
    bubbleText: '待命中，獨立連線 xAI Grok Bot 搜尋代理',
    currentTask: '待命中',
    provider: 'grok-bot',
    model: 'grok-4.7',
    color: '#38bdf8',
    updatedAt: Date.now(),
  },
  {
    id: 'qa-lobster',
    name: '紫鉗審查員',
    role: 'qa',
    title: 'QA / 抓蟲官',
    state: 'idle',
    bubbleText: '待命中，獨立連線 Manus AI 代理系統',
    currentTask: '待命中',
    provider: 'manus',
    model: 'manus-1.6',
    color: '#e879f9',
    updatedAt: Date.now(),
  },
];

export const PROVIDER_API_HOSTS: Record<AIProviderId, string> = {
  demo: 'local://offline-demo-simulator',
  gemini: 'https://generativelanguage.googleapis.com',
  claude: 'https://api.anthropic.com/v1/messages',
  openai: 'https://api.openai.com/v1/chat/completions',
  grok: 'https://api.x.ai/v1/chat/completions',
  'grok-bot': 'https://api.x.ai/v1/responses',
  manus: 'https://api.manus.ai/v1/tasks',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  deepseek: 'https://api.deepseek.com/chat/completions',
};

export const OFFICE_BG_URL = './assets/office-hq.jpg';

export const AGENT_AVATARS: Record<string, string> = {
  'pm-lobster': './assets/avatar-pm.jpg',
  'arch-lobster': './assets/avatar-arch.jpg',
  'coder-lobster': './assets/avatar-coder.jpg',
  'research-lobster': './assets/avatar-research.jpg',
  'qa-lobster': './assets/avatar-qa.jpg',
};

export const AGENT_CHIBIS: Record<string, string> = {
  'pm-lobster': './assets/chibi-pm.png',
  'arch-lobster': './assets/chibi-arch.png',
  'coder-lobster': './assets/chibi-coder.png',
  'research-lobster': './assets/chibi-research.png',
  'qa-lobster': './assets/chibi-qa.png',
};

const makeSpriteSet = (dir: 'pm' | 'arch' | 'coder' | 'res' | 'qa'): Record<SpritePose, string> => ({
  type1: `./assets/sprites/${dir}/type1.webp`,
  type2: `./assets/sprites/${dir}/type2.webp`,
  tea: `./assets/sprites/${dir}/tea.webp`,
  chat: `./assets/sprites/${dir}/chat.webp`,
  walk1: `./assets/sprites/${dir}/walk1.webp`,
  walk2: `./assets/sprites/${dir}/walk2.webp`,
});

export const AGENT_SPRITE_FRAMES: Record<string, Record<SpritePose, string>> = {
  'pm-lobster': makeSpriteSet('pm'),
  'arch-lobster': makeSpriteSet('arch'),
  'coder-lobster': makeSpriteSet('coder'),
  'research-lobster': makeSpriteSet('res'),
  'qa-lobster': makeSpriteSet('qa'),
};

export type DedicatedRoomId =
  | 'panorama'
  | 'pm-room'
  | 'arch-room'
  | 'coder-room'
  | 'res-room'
  | 'qa-room'
  | 'meeting'
  | 'lounge';

export const ROOM_SCENES: Record<DedicatedRoomId, string> = {
  panorama: './assets/room-overview.jpg',
  'pm-room': './assets/room-pm.jpg',
  'arch-room': './assets/room-arch.jpg',
  'coder-room': './assets/room-coder.jpg',
  'res-room': './assets/room-res.jpg',
  'qa-room': './assets/room-qa.jpg',
  meeting: './assets/room-meeting.jpg',
  lounge: './assets/room-lounge.jpg',
};

export const AGENT_PRIVATE_ROOM: Record<string, Exclude<DedicatedRoomId, 'panorama' | 'meeting' | 'lounge'>> = {
  'pm-lobster': 'pm-room',
  'arch-lobster': 'arch-room',
  'coder-lobster': 'coder-room',
  'research-lobster': 'res-room',
  'qa-lobster': 'qa-room',
};




