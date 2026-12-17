import {
  PROVIDER_SPECS,
  type AIProviderId,
  type AgentRole,
  type IntelligenceTier,
  type LobsterAgent,
  type ProviderCredentialMap,
} from '../types/office';

const PKCE_STORAGE_KEY = 'lobster_openrouter_pkce_v1';
const FALLBACK_PUBLIC_CALLBACK = 'https://desmanleung0710.github.io/lobster-office-ai/';

interface StoredPkceState {
  codeVerifier: string;
  callbackUrl: string;
  createdAt: number;
}

export interface AgentAssignmentDecision {
  agentId: string;
  provider: AIProviderId;
  model: string;
  source: 'native-token' | 'openrouter-free' | 'openrouter-paid' | 'demo';
}

export interface GoogleAccountReadinessItem {
  provider: AIProviderId;
  label: string;
  ownerRoleLabel: string;
  status: 'native-token' | 'openrouter-free' | 'needs-google-registration';
  supportsOneClickGoogleOAuth: boolean;
  hasOfficialFreeTier: boolean;
  signupUrl: string;
  message: string;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateCodeVerifier(): string {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return base64UrlEncode(arr);
}

export async function computeS256CodeChallenge(codeVerifier: string): Promise<string> {
  const encoded = new TextEncoder().encode(codeVerifier);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return base64UrlEncode(new Uint8Array(digest));
}

export function resolveOAuthCallbackUrl(): string {
  if (typeof window === 'undefined') return FALLBACK_PUBLIC_CALLBACK;
  if (window.location.protocol === 'file:') {
    // Electron desktop .exe opens OAuth inside a child BrowserWindow and intercepts redirect back to ?code=
    return FALLBACK_PUBLIC_CALLBACK;
  }
  return `${window.location.origin}${window.location.pathname}`;
}

/**
 * Starts RFC 7636 PKCE OAuth with OpenRouter (where users pick "Continue with Google").
 * Works across PWA web, Capacitor Android APK, and Windows Electron (.exe child window).
 */
export async function startOpenRouterGoogleOAuth(): Promise<string> {
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await computeS256CodeChallenge(codeVerifier);
  const callbackUrl = resolveOAuthCallbackUrl();

  const stored: StoredPkceState = {
    codeVerifier,
    callbackUrl,
    createdAt: Date.now(),
  };
  try {
    window.localStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify(stored));
    window.sessionStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Ignore storage quota errors in restricted webviews
  }

  const authUrl = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(
    callbackUrl,
  )}&code_challenge=${encodeURIComponent(codeChallenge)}&code_challenge_method=S256`;

  if (typeof window !== 'undefined') {
    const isElectron =
      typeof navigator !== 'undefined' && navigator.userAgent.toLowerCase().includes('electron');
    if (isElectron) {
      // electron/main.cjs catches openrouter.ai/auth in a child window and fires 'lobster-oauth-code'
      window.open(authUrl, 'lobster_google_oauth', 'width=540,height=720');
    } else {
      window.location.href = authUrl;
    }
  }
  return authUrl;
}

export function consumeStoredCodeVerifier(): string | null {
  if (typeof window === 'undefined') return null;
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      const raw = store.getItem(PKCE_STORAGE_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as StoredPkceState;
      if (parsed.codeVerifier && Date.now() - parsed.createdAt < 15 * 60 * 1000) {
        window.sessionStorage.removeItem(PKCE_STORAGE_KEY);
        window.localStorage.removeItem(PKCE_STORAGE_KEY);
        return parsed.codeVerifier;
      }
    } catch {
      // ignore parse errors
    }
  }
  return null;
}

export async function exchangeOpenRouterAuthCode(
  code: string,
  explicitVerifier?: string | null,
  fetchImpl?: typeof fetch,
): Promise<string> {
  const verifier = explicitVerifier ?? consumeStoredCodeVerifier();
  if (!verifier) {
    throw new Error('找不到 OAuth PKCE 驗證碼，請再按一次「用 Google 帳號一鍵登入」。');
  }
  const fn = fetchImpl ?? fetch;
  const res = await fn('https://openrouter.ai/api/v1/auth/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      code_verifier: verifier,
      code_challenge_method: 'S256',
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`OpenRouter OAuth 換取 Token 失敗 (HTTP ${res.status}): ${body.slice(0, 180)}`);
  }
  const data = (await res.json()) as { key?: string };
  if (!data.key?.trim()) {
    throw new Error('OpenRouter 未回傳有效 API Key，請重新嘗試 Google 授權。');
  }
  return data.key.trim();
}

export function hasSavedProviderToken(
  provider: AIProviderId,
  credentials: ProviderCredentialMap,
): boolean {
  if (provider === 'demo') return false;
  const c = credentials[provider];
  return Boolean(c?.apiKey?.trim() || (provider === 'grok-bot' && c?.customEndpoint?.trim()));
}

const NATIVE_ROLE_PROVIDER: Record<AgentRole, AIProviderId> = {
  pm: 'gemini',
  architect: 'claude',
  coder: 'grok',
  researcher: 'grok-bot',
  qa: 'manus',
};

const TIER_MODELS_DIRECT: Record<AIProviderId, Record<IntelligenceTier, string>> = {
  demo: { 'free-eco': 'lobster-sim-v1', balanced: 'lobster-sim-v1', 'pro-max': 'lobster-sim-v1' },
  gemini: {
    'free-eco': 'gemini-2.5-flash',
    balanced: 'gemini-2.5-flash',
    'pro-max': 'gemini-2.5-pro',
  },
  claude: {
    'free-eco': 'claude-3-5-haiku-latest',
    balanced: 'claude-3-7-sonnet-latest',
    'pro-max': 'claude-sonnet-4-20250514',
  },
  openai: {
    'free-eco': 'gpt-4o-mini',
    balanced: 'gpt-4o',
    'pro-max': 'o3-mini',
  },
  grok: {
    'free-eco': 'grok-3-mini',
    balanced: 'grok-4.6',
    'pro-max': 'grok-4.7',
  },
  'grok-bot': {
    'free-eco': 'grok-4.20-multi-agent',
    balanced: 'grok-4.7',
    'pro-max': 'grok-4.7',
  },
  manus: {
    'free-eco': 'manus-1.6-lite',
    balanced: 'manus-1.6',
    'pro-max': 'manus-1.6-max',
  },
  deepseek: {
    'free-eco': 'deepseek-chat',
    balanced: 'deepseek-chat',
    'pro-max': 'deepseek-reasoner',
  },
  openrouter: {
    'free-eco': 'openrouter/free',
    balanced: 'google/gemini-2.5-flash',
    'pro-max': 'anthropic/claude-sonnet-4',
  },
};

const OPENROUTER_ROLE_MODELS: Record<AgentRole, Record<IntelligenceTier, string>> = {
  pm: {
    'free-eco': 'google/gemini-2.0-flash-exp:free',
    balanced: 'google/gemini-2.5-flash',
    'pro-max': 'anthropic/claude-sonnet-4',
  },
  architect: {
    'free-eco': 'deepseek/deepseek-r1:free',
    balanced: 'anthropic/claude-sonnet-4',
    'pro-max': 'anthropic/claude-sonnet-4',
  },
  coder: {
    'free-eco': 'qwen/qwen3-coder:free',
    balanced: 'anthropic/claude-sonnet-4',
    'pro-max': 'x-ai/grok-4',
  },
  researcher: {
    'free-eco': 'meta-llama/llama-3.3-70b-instruct:free',
    balanced: 'x-ai/grok-4',
    'pro-max': 'deepseek/deepseek-r1',
  },
  qa: {
    'free-eco': 'openrouter/free',
    balanced: 'openai/gpt-4o',
    'pro-max': 'deepseek/deepseek-r1',
  },
};

/**
 * Token-First Smart Assignment:
 * 1) If an AI character's own direct provider (or its preferred native provider) ALREADY has a saved token,
 *    ALWAYS keep/use that dedicated provider token first and select the model matching `tier`!
 * 2) Otherwise, if OpenRouter (connected via 1-click Google OAuth) has a token, bind the character to
 *    OpenRouter (:free models in 'free-eco' tier, or upgraded tier models).
 */
export function buildSmartGoogleFreeAssignments(
  agents: LobsterAgent[],
  credentials: ProviderCredentialMap,
  tier: IntelligenceTier = 'free-eco',
): AgentAssignmentDecision[] {
  const hasOpenRouter = hasSavedProviderToken('openrouter', credentials);

  return agents.map((agent) => {
    const nativeProvider = NATIVE_ROLE_PROVIDER[agent.role];
    const directCandidates: AIProviderId[] = [
      agent.provider !== 'demo' && agent.provider !== 'openrouter' ? agent.provider : nativeProvider,
      nativeProvider,
    ];

    for (const candidate of directCandidates) {
      if (hasSavedProviderToken(candidate, credentials)) {
        return {
          agentId: agent.id,
          provider: candidate,
          model: TIER_MODELS_DIRECT[candidate][tier] ?? PROVIDER_SPECS[candidate].defaultModel,
          source: 'native-token',
        };
      }
    }

    if (hasOpenRouter) {
      const orModel = OPENROUTER_ROLE_MODELS[agent.role][tier] ?? 'openrouter/free';
      return {
        agentId: agent.id,
        provider: 'openrouter',
        model: orModel,
        source: tier === 'free-eco' ? 'openrouter-free' : 'openrouter-paid',
      };
    }

    return {
      agentId: agent.id,
      provider: 'demo',
      model: 'lobster-sim-v1',
      source: 'demo',
    };
  });
}

/**
 * Checks all 5 independent AI platforms + OpenRouter to tell the user clearly:
 * - Which platforms already have a Google-registered API token (active directly),
 * - Which ones are currently backed by OpenRouter Google :free tokens,
 * - Which independent platforms have NOT yet been registered with Google / lack free API tokens.
 */
export function inspectGoogleAccountReadiness(
  credentials: ProviderCredentialMap,
): GoogleAccountReadinessItem[] {
  const hasOpenRouter = hasSavedProviderToken('openrouter', credentials);

  const targets: {
    provider: AIProviderId;
    label: string;
    ownerRoleLabel: string;
    supportsOneClickGoogleOAuth: boolean;
    hasOfficialFreeTier: boolean;
  }[] = [
    {
      provider: 'openrouter',
      label: 'OpenRouter（Google 一鍵免費 Token 中心）',
      ownerRoleLabel: '全體備援／免費 :free 模型通道',
      supportsOneClickGoogleOAuth: true,
      hasOfficialFreeTier: true,
    },
    {
      provider: 'gemini',
      label: 'Google Gemini (AI Studio)',
      ownerRoleLabel: '紅龍指揮官 (PM)',
      supportsOneClickGoogleOAuth: false,
      hasOfficialFreeTier: true,
    },
    {
      provider: 'claude',
      label: 'Anthropic Claude',
      ownerRoleLabel: '金甲架構師 (Architect)',
      supportsOneClickGoogleOAuth: false,
      hasOfficialFreeTier: false,
    },
    {
      provider: 'grok',
      label: 'xAI Grok 4.7',
      ownerRoleLabel: '青螯工程師 (Coder)',
      supportsOneClickGoogleOAuth: false,
      hasOfficialFreeTier: false,
    },
    {
      provider: 'grok-bot',
      label: 'xAI Grok Bot',
      ownerRoleLabel: '藍鬚研究員 (Researcher)',
      supportsOneClickGoogleOAuth: false,
      hasOfficialFreeTier: false,
    },
    {
      provider: 'manus',
      label: 'Manus AI 代理',
      ownerRoleLabel: '紫鉗審查員 (QA)',
      supportsOneClickGoogleOAuth: false,
      hasOfficialFreeTier: false,
    },
  ];

  return targets.map((t) => {
    const spec = PROVIDER_SPECS[t.provider];
    const hasOwn = hasSavedProviderToken(t.provider, credentials);

    if (hasOwn) {
      return {
        ...t,
        status: 'native-token',
        signupUrl: spec.signupUrl,
        message: '已綁定專屬 Token，優先直接連線此官方端點。',
      };
    }

    if (t.provider !== 'openrouter' && hasOpenRouter) {
      return {
        ...t,
        status: 'openrouter-free',
        signupUrl: spec.signupUrl,
        message: t.hasOfficialFreeTier
          ? '目前由 OpenRouter (:free) 免費接管；亦可點此以現有 Google 帳號領取官方免費 Gemini Key 提升限額。'
          : '該官網未開放第三方 Google 一鍵免費 Token（尚未綁定專屬 Key），現已自動轉由 Google 免費通道 (:free) 運作。',
      };
    }

    return {
      ...t,
      status: 'needs-google-registration',
      signupUrl: spec.signupUrl,
      message:
        t.provider === 'openrouter'
          ? '尚未連接 Google 帳號！點上方「一鍵用 Google 帳號登入」即自動取得免費 Token。'
          : t.hasOfficialFreeTier
            ? '尚未綁定獨立 Key，可點此用現有 Google 帳號登入 AI Studio 領取免費 Key。'
            : '尚未偵測到此帳號的 Google 註冊 / API Key，且官網不提供自動一鍵免費 Token；可點此先用 Google 帳號開戶，或用上方 OpenRouter 一鍵免費通道。',
    };
  });
}
