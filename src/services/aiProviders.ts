import {
  PROVIDER_SPECS,
  type AIProviderId,
  type AgentRole,
  type ProviderCredentialMap,
  type ProviderCredentials,
} from '../types/office';

export interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AICallRequest {
  provider: AIProviderId;
  model: string;
  agentRole: AgentRole;
  agentName: string;
  systemPrompt: string;
  userPrompt: string;
  history?: ChatTurn[];
  credentials: ProviderCredentialMap;
  projectGoal?: string;
  phase?: string;
  bugFixAttempt?: number;
  signal?: AbortSignal;
  onProgress?: (statusText: string) => void;
  fetchImpl?: typeof fetch;
  /** Auto-route to openrouter/free when rate-limited (429) or when direct provider has no key/quota and OpenRouter token exists */
  allowFreeFallback?: boolean;
}

export interface AICallResponse {
  text: string;
  provider: AIProviderId;
  model: string;
  externalUrl?: string;
}

export interface ProviderTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
}

function applyCorsProxy(url: string, corsProxyUrl?: string): string {
  const proxy = corsProxyUrl?.trim();
  if (!proxy) return url;
  if (proxy.endsWith('=') || proxy.endsWith('/')) {
    return `${proxy}${encodeURIComponent(url)}`;
  }
  return `${proxy}/${url}`;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new DOMException('已取消執行', 'AbortError'));
        },
        { once: true },
      );
    }
  });
}

/**
 * Rich built-in Demo simulation engine so users can watch the entire 5-lobster workflow
 * (group meeting -> architecture -> coding -> bug catch -> bug fix -> daily memo) immediately without keys.
 */
async function callDemoProvider(req: AICallRequest): Promise<AICallResponse> {
  const goal = (req.projectGoal || req.userPrompt || '像素風跨平台應用程式').slice(0, 80);
  await sleep(950, req.signal);

  if (req.phase === 'memo') {
    return {
      provider: 'demo',
      model: 'lobster-sim-v1',
      text: JSON.stringify({
        title: `龍蝦辦公室日報：完成「${goal}」MVP 開發`,
        summary: `今天我們 5 隻龍蝦團隊圍在會議桌針對「${goal}」完成了需求拆解、技術架構定案、核心程式實作，還成功抓出並修復了 1 個狀態同步邊界 Bug，最後全部歸檔同步上線！明天繼續喝咖啡再戰新功能！`,
        highlights: [
          `總監龍蝦拆解了「${goal}」的核心功能與驗收標準`,
          '研究員與架構師敲定 TypeScript 模組與雲端即時同步結構',
          '工程師產出完整可執行核心模組與介面元件',
          'QA 審查員於 Bug 區攔截並協助修復邊界條件錯誤，最終通過驗收',
        ],
      }),
    };
  }

  switch (req.agentRole) {
    case 'pm':
      return {
        provider: 'demo',
        model: 'lobster-sim-v1',
        text: [
          `各位龍蝦同事開會啦！今天老闆交辦的專案是：**「${goal}」**。`,
          '',
          '我先把整體目標拆成 3 個可交付里程碑：',
          '1. **技術調研與架構規格**：請 @藍鬚研究員 與 @金甲架構師 確認資料流與模組切分。',
          '2. **核心功能與介面實作**：請 @青螯工程師 產出可執行的核心程式碼與 UI 元件。',
          '3. **審查與邊界驗證**：請 @紫鉗審查員 做 Code Review，有任何 Bug 立刻回報修正！',
          '',
          '```json:tasks',
          JSON.stringify(
            [
              {
                title: '確認技術選型與系統架構規格',
                description: `針對「${goal}」設計核心資料結構與模組介面`,
                assigneeId: 'arch-lobster',
              },
              {
                title: '開發核心邏輯與互動元件',
                description: `實作「${goal}」主要業務邏輯與響應式介面`,
                assigneeId: 'coder-lobster',
              },
              {
                title: '執行程式碼審查與邊界條件測試',
                description: '檢查錯誤處理、狀態同步與型別安全性',
                assigneeId: 'qa-lobster',
              },
            ],
            null,
            2,
          ),
          '```',
        ].join('\n'),
      };

    case 'researcher':
      return {
        provider: 'demo',
        model: 'lobster-sim-v1',
        text: [
          `收到 @紅龍總監！我剛快速調研完「${goal}」的最佳實務：`,
          '- **前端框架**：採用 TypeScript + 模組化狀態管理，確保手機與電腦端都能流暢互動。',
          '- **同步與持久化**：建議使用樂觀更新搭配時間戳衝突處理，斷網重連時自動補同步。',
          '- **開發建議**：先把核心引擎寫成純函式模組，方便自動化測試驗證。',
          '',
          '交棒給 @金甲架構師 定案系統設計！',
        ].join('\n'),
      };

    case 'architect':
      return {
        provider: 'demo',
        model: 'lobster-sim-v1',
        text: [
          `感謝 @藍鬚研究員 的調研，我已完成「${goal}」的系統架構設計，並整理成規格文件交付給 @青螯工程師：`,
          '',
          '```markdown:docs/ARCHITECTURE.md',
          `# ${goal} — 系統架構設計`,
          '',
          '## 1. 模組分層',
          '- `src/core/engine.ts`：核心狀態機與業務規則（純函式，易於單元測試）',
          '- `src/components/WorkspaceView.tsx`：跨裝置響應式互動介面',
          '- `src/services/sync.ts`：即時狀態同步與離線重連佇列',
          '',
          '## 2. 驗收標準',
          '- 支援輸入驗證與空值防呆',
          '- 狀態變更需包含 `updatedAt` 時間戳以利雙端同步',
          '```',
        ].join('\n'),
      };

    case 'coder':
      if ((req.bugFixAttempt ?? 0) > 0) {
        return {
          provider: 'demo',
          model: 'lobster-sim-v1',
          text: [
            '收到 @紫鉗審查員 的 Bug 回報！我已經補上空白輸入防呆檢查與錯誤保護，請重新審查：',
            '',
            '```typescript:src/core/engine.ts',
            `// ${goal} — 核心狀態引擎（v2 已修復輸入驗證 Bug）`,
            'export interface ProjectItem {',
            '  id: string;',
            '  title: string;',
            '  done: boolean;',
            '  updatedAt: number;',
            '}',
            '',
            'export function addProjectItem(list: ProjectItem[], rawTitle: string): ProjectItem[] {',
            '  const title = rawTitle.trim();',
            '  if (!title) {',
            '    throw new Error("標題不可為空白");',
            '  }',
            '  return [',
            '    ...list,',
            '    { id: `item_${Date.now()}`, title, done: false, updatedAt: Date.now() },',
            '  ];',
            '}',
            '',
            'export function toggleProjectItem(list: ProjectItem[], id: string): ProjectItem[] {',
            '  return list.map((item) =>',
            '    item.id === id ? { ...item, done: !item.done, updatedAt: Date.now() } : item,',
            '  );',
            '}',
            '```',
          ].join('\n'),
        };
      }
      return {
        provider: 'demo',
        model: 'lobster-sim-v1',
        text: [
          `架構清楚明瞭！我已完成「${goal}」第一版核心模組程式碼，送交 @紫鉗審查員 驗收：`,
          '',
          '```typescript:src/core/engine.ts',
          `// ${goal} — 核心狀態引擎（v1 初版）`,
          'export interface ProjectItem {',
          '  id: string;',
          '  title: string;',
          '  done: boolean;',
          '  updatedAt: number;',
          '}',
          '',
          'export function addProjectItem(list: ProjectItem[], title: string): ProjectItem[] {',
          '  return [...list, { id: `item_${Date.now()}`, title, done: false, updatedAt: Date.now() }];',
          '}',
          '```',
        ].join('\n'),
      };

    case 'qa':
      if ((req.bugFixAttempt ?? 0) === 0) {
        return {
          provider: 'demo',
          model: 'lobster-sim-v1',
          text: [
            '[BUG_FOUND] 我在 Bug 排查區發現一個邊界問題！',
            '- **問題位置**：`src/core/engine.ts` 中的 `addProjectItem`',
            '- **缺陷描述**：尚未檢查 `title.trim()` 為空字串的情況，且缺少狀態切換函式 `toggleProjectItem`。',
            '- **建議動作**：請 @青螯工程師 補上空值防呆與切換功能後重新提交！',
          ].join('\n'),
        };
      }
      return {
        provider: 'demo',
        model: 'lobster-sim-v1',
        text: [
          '[APPROVED] 複查通過！🎉',
          '- 已驗證空白標題防呆邏輯與時間戳更新皆正確。',
          '- 程式碼結構清晰、無型別錯誤，可以交付同步上線並撰寫今日開發小記！',
        ].join('\n'),
      };
  }
}

async function callOpenAICompatible(
  url: string,
  apiKey: string,
  model: string,
  req: AICallRequest,
  extraHeaders: Record<string, string> = {},
): Promise<string> {
  const fetchFn = req.fetchImpl ?? fetch;
  const messages: ChatTurn[] = [
    { role: 'system', content: req.systemPrompt },
    ...(req.history ?? []),
    { role: 'user', content: req.userPrompt },
  ];

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const res = await fetchFn(url, {
    method: 'POST',
    headers,
    signal: req.signal,
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.7,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${errBody.slice(0, 260) || res.statusText}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    output_text?: string;
    reply?: string;
    content?: string;
  };
  const text =
    data.choices?.[0]?.message?.content ??
    data.output_text ??
    data.reply ??
    data.content;
  if (!text) {
    throw new Error('模型回傳內容為空，請檢查模型名稱或端點格式');
  }
  return text.trim();
}

async function callGemini(creds: ProviderCredentials, req: AICallRequest): Promise<string> {
  const apiKey = creds.apiKey?.trim();
  if (!apiKey) throw new Error('尚未設定 Google Gemini API Key');
  const fetchFn = req.fetchImpl ?? fetch;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    req.model,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = [
    ...(req.history ?? []).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }],
    })),
    { role: 'user', parts: [{ text: req.userPrompt }] },
  ];

  const res = await fetchFn(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: req.signal,
    body: JSON.stringify({
      system_instruction: { parts: [{ text: req.systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.7 },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${errBody.slice(0, 260)}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();
  if (!text) throw new Error('Gemini 回傳內容為空');
  return text;
}

async function callClaude(creds: ProviderCredentials, req: AICallRequest): Promise<string> {
  const apiKey = creds.apiKey?.trim();
  if (!apiKey) throw new Error('尚未設定 Anthropic Claude API Key');
  const fetchFn = req.fetchImpl ?? fetch;

  const messages = [
    ...(req.history ?? []).map((h) => ({
      role: h.role === 'assistant' ? 'assistant' : 'user',
      content: h.content,
    })),
    { role: 'user', content: req.userPrompt },
  ];

  const res = await fetchFn('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    signal: req.signal,
    body: JSON.stringify({
      model: req.model,
      max_tokens: 2048,
      system: req.systemPrompt,
      messages,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Claude HTTP ${res.status}: ${errBody.slice(0, 260)}`);
  }

  const data = (await res.json()) as {
    content?: { type?: string; text?: string }[];
  };
  const text = data.content
    ?.filter((c) => c.type === 'text')
    .map((c) => c.text ?? '')
    .join('\n')
    .trim();
  if (!text) throw new Error('Claude 回傳內容為空');
  return text;
}

/**
 * Grok Bot adapter:
 * - Mode 1 ('responses-tools'): Uses xAI Responses API (https://api.x.ai/v1/responses) with autonomous web_search + x_search tools
 * - Mode 2 ('custom-bot'): Calls user's custom Grok Bot HTTP / OpenAI-compatible webhook endpoint
 */
async function callGrokBot(creds: ProviderCredentials, req: AICallRequest): Promise<string> {
  const apiKey = creds.apiKey?.trim() ?? '';
  const mode = creds.grokBotMode ?? (creds.customEndpoint?.trim() ? 'custom-bot' : 'responses-tools');

  if (mode === 'custom-bot' && creds.customEndpoint?.trim()) {
    req.onProgress?.('連線至自訂 Grok Bot 端點中...');
    return callOpenAICompatible(
      applyCorsProxy(creds.customEndpoint.trim(), creds.corsProxyUrl),
      apiKey,
      req.model,
      req,
    );
  }

  if (!apiKey) {
    throw new Error('尚未設定 Grok Bot（xAI）API Key，或請改填自訂 Grok Bot Endpoint');
  }

  req.onProgress?.('Grok Bot 啟動自主搜尋工具分析中...');
  const fetchFn = req.fetchImpl ?? fetch;
  const endpoint = applyCorsProxy('https://api.x.ai/v1/responses', creds.corsProxyUrl);

  const inputMessages = [
    { role: 'system', content: req.systemPrompt },
    ...(req.history ?? []),
    { role: 'user', content: req.userPrompt },
  ];

  const res = await fetchFn(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal: req.signal,
    body: JSON.stringify({
      model: req.model === 'custom-grok-bot' ? 'grok-4.7' : req.model,
      input: inputMessages,
      tools: [{ type: 'web_search' }, { type: 'x_search' }],
    }),
  });

  if (!res.ok) {
    // Graceful fallback to standard Grok chat completions if Responses API tool tier is unavailable
    if (res.status === 400 || res.status === 404) {
      req.onProgress?.('自動切換至 Grok 標準對話通道...');
      return callOpenAICompatible(
        applyCorsProxy('https://api.x.ai/v1/chat/completions', creds.corsProxyUrl),
        apiKey,
        req.model === 'custom-grok-bot' ? 'grok-4.7' : req.model,
        req,
      );
    }
    const errBody = await res.text().catch(() => '');
    throw new Error(`Grok Bot HTTP ${res.status}: ${errBody.slice(0, 260)}`);
  }

  const data = (await res.json()) as {
    output_text?: string;
    output?: { content?: { type?: string; text?: string }[] }[];
  };
  const direct = data.output_text?.trim();
  if (direct) return direct;

  const extracted = (data.output ?? [])
    .flatMap((o) => o.content ?? [])
    .map((c) => c.text ?? '')
    .join('\n')
    .trim();
  if (!extracted) throw new Error('Grok Bot 回傳內容為空');
  return extracted;
}

/**
 * Manus AI Asynchronous Agent API adapter (https://api.manus.ai/v1/tasks)
 * Creates a Manus agent task, polls until completed, and extracts text/artifact outputs.
 */
async function callManus(
  creds: ProviderCredentials,
  req: AICallRequest,
): Promise<{ text: string; externalUrl?: string }> {
  const apiKey = creds.apiKey?.trim();
  if (!apiKey) throw new Error('尚未設定 Manus AI API Key');

  const fetchFn = req.fetchImpl ?? fetch;
  const baseEndpoint = (creds.customEndpoint?.trim() || 'https://api.manus.ai/v1/tasks').replace(
    /\/+$/,
    '',
  );
  const createUrl = applyCorsProxy(baseEndpoint, creds.corsProxyUrl);

  const combinedPrompt = [
    `[角色指令]\n${req.systemPrompt}`,
    req.history?.length
      ? `[先前群組討論]\n${req.history.map((h) => `${h.role}: ${h.content}`).join('\n')}`
      : '',
    `[本次任務]\n${req.userPrompt}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  req.onProgress?.('正在向 Manus 雲端代理派發任務...');
  let createRes: Response;
  try {
    createRes = await fetchFn(createUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        API_KEY: apiKey,
      },
      signal: req.signal,
      body: JSON.stringify({
        prompt: combinedPrompt,
        agentProfile: creds.manusProfile || req.model || 'manus-1.6',
        taskMode: 'adaptive',
        createShareableLink: true,
      }),
    });
  } catch (err) {
    throw new Error(
      `無法直連 Manus API（可能是瀏覽器 CORS 限制）：${err instanceof Error ? err.message : String(err)}。建議在 AI 設定中填入自架 CORS Proxy URL。`,
    );
  }

  if (!createRes.ok) {
    const errBody = await createRes.text().catch(() => '');
    throw new Error(`Manus 建立任務失敗 HTTP ${createRes.status}: ${errBody.slice(0, 260)}`);
  }

  const created = (await createRes.json()) as {
    task_id?: string;
    id?: string;
    task_url?: string;
    output_text?: string;
    status?: string;
  };

  if (created.output_text) {
    return { text: created.output_text.trim(), externalUrl: created.task_url };
  }

  const taskId = created.task_id ?? created.id;
  if (!taskId) {
    throw new Error('Manus API 未回傳有效的 task_id');
  }

  // Poll Manus async task (up to 45 attempts, 2.5s interval)
  const pollUrl = applyCorsProxy(`${baseEndpoint}/${encodeURIComponent(taskId)}`, creds.corsProxyUrl);
  for (let attempt = 1; attempt <= 45; attempt++) {
    req.onProgress?.(`Manus 代理雲端執行中（輪詢第 ${attempt} 次）...`);
    await sleep(2500, req.signal);

    const pollRes = await fetchFn(pollUrl, {
      method: 'GET',
      headers: { API_KEY: apiKey },
      signal: req.signal,
    });
    if (!pollRes.ok) {
      const errBody = await pollRes.text().catch(() => '');
      throw new Error(`Manus 輪詢失敗 HTTP ${pollRes.status}: ${errBody.slice(0, 200)}`);
    }

    const taskData = (await pollRes.json()) as {
      status?: string;
      task_url?: string;
      error?: string;
      output?: Array<{
        type?: string;
        role?: string;
        content?: Array<{ type?: string; text?: string; fileUrl?: string; fileName?: string }> | string;
        text?: string;
      }>;
    };

    if (taskData.status === 'failed' || taskData.status === 'error') {
      throw new Error(`Manus 任務執行失敗：${taskData.error || '未知錯誤'}`);
    }

    if (taskData.status === 'completed' || taskData.status === 'finished') {
      const chunks: string[] = [];
      for (const item of taskData.output ?? []) {
        if (typeof item.text === 'string' && item.text.trim()) {
          chunks.push(item.text.trim());
        }
        if (typeof item.content === 'string' && item.content.trim()) {
          chunks.push(item.content.trim());
        } else if (Array.isArray(item.content)) {
          for (const part of item.content) {
            if (part.text?.trim()) chunks.push(part.text.trim());
            if (part.fileUrl) {
              chunks.push(`📎 產出檔案：[${part.fileName || '下載檔案'}](${part.fileUrl})`);
            }
          }
        }
      }
      const finalText = chunks.join('\n\n').trim() || `Manus 任務已完成（ID: ${taskId}）。`;
      return { text: finalText, externalUrl: taskData.task_url ?? created.task_url };
    }
  }

  throw new Error(`Manus 任務執行逾時（任務編號 ${taskId}），請稍後到 Manus 控制台檢視結果。`);
}

function shouldTriggerFreeFallback(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    /尚未設定/.test(msg) ||
    /HTTP (401|402|403|404|429|502|503)/.test(msg) ||
    /CORS|Failed to fetch|rate limit|quota/i.test(msg)
  );
}

async function callOpenRouterDirect(
  apiKey: string,
  model: string,
  req: AICallRequest,
): Promise<AICallResponse> {
  const text = await callOpenAICompatible(
    'https://openrouter.ai/api/v1/chat/completions',
    apiKey,
    model,
    req,
    {
      'HTTP-Referer':
        typeof window !== 'undefined' ? window.location.origin : 'https://lobster-office.app',
      'X-Title': 'Lobster Office AI',
    },
  );
  return { text, provider: 'openrouter', model };
}

async function callPrimaryProvider(req: AICallRequest): Promise<AICallResponse> {
  const creds = req.credentials[req.provider] ?? {};

  if (req.provider === 'demo') {
    return callDemoProvider(req);
  }

  if (req.provider === 'gemini') {
    const text = await callGemini(creds, req);
    return { text, provider: 'gemini', model: req.model };
  }

  if (req.provider === 'claude') {
    const text = await callClaude(creds, req);
    return { text, provider: 'claude', model: req.model };
  }

  if (req.provider === 'openai') {
    const apiKey = creds.apiKey?.trim();
    if (!apiKey) throw new Error('尚未設定 OpenAI API Key');
    const text = await callOpenAICompatible(
      'https://api.openai.com/v1/chat/completions',
      apiKey,
      req.model,
      req,
    );
    return { text, provider: 'openai', model: req.model };
  }

  if (req.provider === 'grok') {
    const apiKey = creds.apiKey?.trim();
    if (!apiKey) throw new Error('尚未設定 xAI Grok API Key');
    const url = applyCorsProxy(
      creds.customEndpoint?.trim() || 'https://api.x.ai/v1/chat/completions',
      creds.corsProxyUrl,
    );
    const text = await callOpenAICompatible(url, apiKey, req.model, req);
    return { text, provider: 'grok', model: req.model };
  }

  if (req.provider === 'grok-bot') {
    const text = await callGrokBot(creds, req);
    return { text, provider: 'grok-bot', model: req.model };
  }

  if (req.provider === 'manus') {
    const result = await callManus(creds, req);
    return {
      text: result.text,
      provider: 'manus',
      model: req.model,
      externalUrl: result.externalUrl,
    };
  }

  if (req.provider === 'openrouter') {
    const apiKey = creds.apiKey?.trim();
    if (!apiKey) throw new Error('尚未設定 OpenRouter API Key');
    try {
      return await callOpenRouterDirect(apiKey, req.model, req);
    } catch (err) {
      if (
        req.allowFreeFallback !== false &&
        req.model !== 'openrouter/free' &&
        (req.model.endsWith(':free') || /HTTP (429|404|502|503)/.test(String(err)))
      ) {
        req.onProgress?.('免費模型遇限流，自動輪替至 openrouter/free 免費備援通道...');
        return callOpenRouterDirect(apiKey, 'openrouter/free', req);
      }
      throw err;
    }
  }

  if (req.provider === 'deepseek') {
    const apiKey = creds.apiKey?.trim();
    if (!apiKey) throw new Error('尚未設定 DeepSeek API Key');
    const text = await callOpenAICompatible(
      'https://api.deepseek.com/chat/completions',
      apiKey,
      req.model,
      req,
    );
    return { text, provider: 'deepseek', model: req.model };
  }

  throw new Error(`不支援的 AI 供應商：${req.provider}`);
}

export async function callAIProvider(req: AICallRequest): Promise<AICallResponse> {
  try {
    return await callPrimaryProvider(req);
  } catch (err) {
    const openrouterKey = req.credentials.openrouter?.apiKey?.trim();
    if (
      req.allowFreeFallback !== false &&
      req.provider !== 'demo' &&
      req.provider !== 'openrouter' &&
      openrouterKey &&
      shouldTriggerFreeFallback(err)
    ) {
      req.onProgress?.(
        `${PROVIDER_SPECS[req.provider]?.shortName ?? req.provider} 暫無可用免費額度，自動改用 Google 免費通道 (openrouter/free)...`,
      );
      return callOpenRouterDirect(openrouterKey, 'openrouter/free', req);
    }
    throw err;
  }
}

export async function testProviderConnection(
  provider: AIProviderId,
  credentials: ProviderCredentialMap,
  model?: string,
  fetchImpl?: typeof fetch,
): Promise<ProviderTestResult> {
  const spec = PROVIDER_SPECS[provider];
  const chosenModel = model || spec.defaultModel;
  const started = Date.now();
  try {
    const res = await callAIProvider({
      provider,
      model: chosenModel,
      agentRole: 'pm',
      agentName: '測試龍蝦',
      systemPrompt: '你是龍蝦辦公室的連線測試助手，請用繁體中文回覆一句簡短的「連線成功」。',
      userPrompt: '請回覆「龍蝦辦公室連線成功！」',
      credentials,
      fetchImpl,
    });
    return {
      ok: true,
      latencyMs: Date.now() - started,
      message: res.text.slice(0, 90),
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}
