import { describe, expect, it, vi } from 'vitest';
import { decryptCredentials, encryptCredentials } from '../vault';
import { callAIProvider } from '../aiProviders';
import {
  extractArtifactsFromText,
  extractTasksFromText,
  runAutonomousWorkflow,
  type OrchestratorAdapter,
} from '../orchestrator';
import {
  AGENT_SPRITE_FRAMES,
  DEFAULT_AGENTS,
  type DailyMemo,
  type GroupMessage,
  type LobsterAgent,
  type OfficeProject,
  type OfficeTask,
  type ProjectArtifact,
} from '../../types/office';
import {
  LOUNGE_SEAT_XS,
  MANSION_ROOMS,
  MEETING_CHAIR_XS,
  computeMansionPath,
} from '../../office/mansionGraph';
import {
  buildSmartGoogleFreeAssignments,
  exchangeOpenRouterAuthCode,
  inspectGoogleAccountReadiness,
} from '../oauthGoogle';

describe('Encrypted API Key Vault (Web Crypto AES-GCM)', () => {
  it('encrypts and decrypts multi-provider credentials including Grok, Grok Bot, and Manus', async () => {
    const input = {
      gemini: { apiKey: 'AIza-test-123' },
      grok: { apiKey: 'xai-test-456' },
      'grok-bot': {
        apiKey: 'xai-bot-789',
        grokBotMode: 'responses-tools' as const,
      },
      manus: {
        apiKey: 'manus-key-999',
        manusProfile: 'manus-1.6-max' as const,
      },
    };
    const encrypted = await encryptCredentials(input, '2026pin');
    expect(encrypted.encryptedVault).not.toContain('xai-test-456');

    const decrypted = await decryptCredentials(encrypted, '2026pin');
    expect(decrypted).toEqual(input);

    await expect(decryptCredentials(encrypted, 'wrong-pin')).rejects.toThrow(/PIN 碼錯誤/);
  });
});

describe('Multi-AI Provider Adapters (Grok, Grok Bot, Manus, Gemini, Claude)', () => {
  it('calls xAI Grok chat completions endpoint with Bearer token', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '來自 Grok 4.7 的回覆' } }],
      }),
    });

    const res = await callAIProvider({
      provider: 'grok',
      model: 'grok-4.7',
      agentRole: 'coder',
      agentName: '青螯工程師',
      systemPrompt: '你是工程師',
      userPrompt: '哈囉',
      credentials: { grok: { apiKey: 'xai-secret' } },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.text).toBe('來自 Grok 4.7 的回覆');
    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.x.ai/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer xai-secret' }),
      }),
    );
  });

  it('calls xAI Grok Bot Responses API with web_search and x_search tools', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ output_text: 'Grok Bot 即時搜尋結論' }),
    });

    const res = await callAIProvider({
      provider: 'grok-bot',
      model: 'grok-4.7',
      agentRole: 'researcher',
      agentName: '藍鬚研究員',
      systemPrompt: '你是研究員',
      userPrompt: '查最新技術',
      credentials: {
        'grok-bot': { apiKey: 'xai-bot-key', grokBotMode: 'responses-tools' },
      },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.text).toBe('Grok Bot 即時搜尋結論');
    const [calledUrl, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe('https://api.x.ai/v1/responses');
    const body = JSON.parse(String(init.body));
    expect(body.tools).toEqual([{ type: 'web_search' }, { type: 'x_search' }]);
  });

  it('creates and polls Manus async agent task using API_KEY header', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          task_id: 'task_manus_001',
          task_url: 'https://manus.im/share/task_manus_001',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          status: 'completed',
          output: [{ content: [{ type: 'output_text', text: 'Manus 任務完成報告！' }] }],
        }),
      });

    vi.useFakeTimers();
    const promise = callAIProvider({
      provider: 'manus',
      model: 'manus-1.6',
      agentRole: 'qa',
      agentName: '紫鉗審查員',
      systemPrompt: '你是 QA',
      userPrompt: '檢查程式碼',
      credentials: { manus: { apiKey: 'manus-token-123', manusProfile: 'manus-1.6' } },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await vi.advanceTimersByTimeAsync(2600);
    const res = await promise;
    vi.useRealTimers();

    expect(res.text).toContain('Manus 任務完成報告！');
    expect(res.externalUrl).toBe('https://manus.im/share/task_manus_001');
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch.mock.calls[0][0]).toBe('https://api.manus.ai/v1/tasks');
    expect(mockFetch.mock.calls[1][0]).toBe('https://api.manus.ai/v1/tasks/task_manus_001');
  });
});

describe('Autonomous Multi-AI Orchestrator Loop', () => {
  it('parses fenced code artifacts and task arrays accurately', () => {
    const sample = [
      '```json:tasks',
      '[{"title":"建立核心模組","description":"寫 engine.ts","assigneeId":"coder-lobster"}]',
      '```',
      '```typescript:src/core/app.ts',
      'export const ok = true;',
      '```',
    ].join('\n');

    const tasks = extractTasksFromText(sample);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toBe('建立核心模組');

    const files = extractArtifactsFromText(sample, 'coder-lobster', []);
    expect(files).toHaveLength(1);
    expect(files[0].path).toBe('src/core/app.ts');
    expect(files[0].content).toBe('export const ok = true;');
  });

  it('runs planning -> coding -> bug catch -> bug fix -> approval -> daily memo end-to-end', async () => {
    let project: OfficeProject = {
      id: 'main_studio',
      title: '測試專案',
      goal: '建立像素番茄鐘',
      phase: 'idle',
      round: 0,
      maxRounds: 8,
      runnerDeviceId: 'dev_test',
      runnerDeviceLabel: 'Test Runner',
      runnerHeartbeatAt: Date.now(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    let agents: LobsterAgent[] = DEFAULT_AGENTS.map((a) => ({ ...a }));
    const messages: GroupMessage[] = [];
    const tasks: OfficeTask[] = [];
    const artifacts: ProjectArtifact[] = [];
    const memos: DailyMemo[] = [];
    const seenStates: string[] = [];

    const adapter: OrchestratorAdapter = {
      getAgents: () => agents,
      getMessages: () => messages,
      getTasks: () => tasks,
      getArtifacts: () => artifacts,
      updateProject: async (patch) => {
        project = { ...project, ...patch };
      },
      updateAgent: async (id, patch) => {
        if (patch.state) seenStates.push(`${id}:${patch.state}`);
        agents = agents.map((a) => (a.id === id ? { ...a, ...patch } : a));
      },
      addMessage: async (m) => {
        messages.push({ ...m, id: `m_${messages.length}`, createdAt: Date.now() });
      },
      upsertTask: async (t) => {
        const idx = tasks.findIndex((x) => x.id === t.id);
        if (idx >= 0) tasks[idx] = t;
        else tasks.push(t);
      },
      upsertArtifact: async (a) => {
        const idx = artifacts.findIndex((x) => x.id === a.id);
        if (idx >= 0) artifacts[idx] = a;
        else artifacts.push(a);
      },
      saveMemo: async (memo) => {
        memos.push(memo);
      },
      // Fast deterministic mock of demo workflow without 950ms delays
      callAI: async (req) => {
        if (req.phase === 'memo') {
          return {
            provider: 'demo',
            model: 'sim',
            text: '{"title":"日報","summary":"完成開發","highlights":["完成核心程式"]}',
          };
        }
        if (req.agentRole === 'pm') {
          return {
            provider: 'demo',
            model: 'sim',
            text: '開會啦\n```json:tasks\n[{"title":"架構","assigneeId":"arch-lobster"},{"title":"實作","assigneeId":"coder-lobster"},{"title":"測試","assigneeId":"qa-lobster"}]\n```',
          };
        }
        if (req.agentRole === 'architect') {
          return {
            provider: 'demo',
            model: 'sim',
            text: '架構如下\n```markdown:docs/ARCH.md\n# Arch\n```',
          };
        }
        if (req.agentRole === 'coder') {
          return {
            provider: 'demo',
            model: 'sim',
            text: `程式 v${(req.bugFixAttempt ?? 0) + 1}\n\`\`\`typescript:src/index.ts\nexport const v = ${(req.bugFixAttempt ?? 0) + 1};\n\`\`\``,
          };
        }
        if (req.agentRole === 'qa') {
          return {
            provider: 'demo',
            model: 'sim',
            text: (req.bugFixAttempt ?? 0) === 0 ? '[BUG_FOUND] 需要修空值' : '[APPROVED] 全部通過！',
          };
        }
        return { provider: 'demo', model: 'sim', text: '調研完畢' };
      },
    };

    await runAutonomousWorkflow({
      project,
      credentials: {},
      adapter,
      maxBugFixRetries: 2,
    });

    expect(project.phase).toBe('done');
    expect(seenStates).toContain('qa-lobster:error');
    expect(seenStates).toContain('coder-lobster:syncing');
    expect(artifacts.find((a) => a.path === 'src/index.ts')?.version).toBe(2);
    expect(tasks.every((t) => t.status === 'done')).toBe(true);
    expect(memos).toHaveLength(1);
  });
});

describe('2-Story Mansion Physics Graph & 30 Sprite Poses', () => {
  it('routes same-floor movement cleanly through intermediate hinged doors', () => {
    const pmDesk = MANSION_ROOMS['pm-room'];
    const path = computeMansionPath(pmDesk.seatX, pmDesk.floorY, MEETING_CHAIR_XS[1], 2);
    const doorIds = path.filter((wp) => wp.doorId).map((wp) => wp.doorId);
    expect(doorIds).toEqual(['d-2f-pm-arch', 'd-2f-arch-meet']);
    expect(path.some((wp) => wp.isStair)).toBe(false);
    expect(path[path.length - 1]).toEqual({
      x: MEETING_CHAIR_XS[1],
      y: 44,
      floor: 2,
    });
  });

  it('routes cross-floor navigation via 2F-to-1F staircase and tea lounge doors', () => {
    const pmDesk = MANSION_ROOMS['pm-room'];
    const path = computeMansionPath(pmDesk.seatX, pmDesk.floorY, LOUNGE_SEAT_XS[0], 1);
    const stairPoints = path.filter((wp) => wp.isStair);
    expect(stairPoints).toHaveLength(3);
    const doorIds = path.filter((wp) => wp.doorId).map((wp) => wp.doorId);
    expect(doorIds).toContain('d-2f-meet-stairs');
    expect(doorIds).toContain('d-1f-lounge-stairs');
    expect(path[path.length - 1]).toEqual({
      x: LOUNGE_SEAT_XS[0],
      y: 92,
      floor: 1,
    });
  });

  it('provides all 6 transparent sprite pose frames for every default AI character', () => {
    const poses = ['type1', 'type2', 'tea', 'chat', 'walk1', 'walk2'] as const;
    for (const agent of DEFAULT_AGENTS) {
      const set = AGENT_SPRITE_FRAMES[agent.id];
      expect(set).toBeDefined();
      for (const pose of poses) {
        expect(set[pose]).toMatch(/^\.\/assets\/sprites\/.+\.webp$/);
      }
    }
  });
});

describe('Google One-Click Free Login, Token-First Tiering & 429 Fallback', () => {
  it('keeps native token providers first and routes unconfigured agents to :free models', () => {
    const creds = {
      gemini: { apiKey: 'AIza-my-free-gemini' },
      openrouter: { apiKey: 'sk-or-v1-google-oauth' },
    };

    const freeDecisions = buildSmartGoogleFreeAssignments(DEFAULT_AGENTS, creds, 'free-eco');
    const pm = freeDecisions.find((d) => d.agentId === 'pm-lobster');
    const coder = freeDecisions.find((d) => d.agentId === 'coder-lobster');

    expect(pm).toMatchObject({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      source: 'native-token',
    });
    expect(coder).toMatchObject({
      provider: 'openrouter',
      model: 'qwen/qwen3-coder:free',
      source: 'openrouter-free',
    });

    const proDecisions = buildSmartGoogleFreeAssignments(DEFAULT_AGENTS, creds, 'pro-max');
    expect(proDecisions.find((d) => d.agentId === 'pm-lobster')?.model).toBe('gemini-2.5-pro');
    expect(proDecisions.find((d) => d.agentId === 'coder-lobster')?.model).toBe('x-ai/grok-4');
  });

  it('reports readiness status clearly for native token vs free fallback vs unregistered platforms', () => {
    const items = inspectGoogleAccountReadiness({
      gemini: { apiKey: 'AIza-key' },
      openrouter: { apiKey: 'sk-or-oauth' },
    });
    expect(items.find((i) => i.provider === 'gemini')?.status).toBe('native-token');
    expect(items.find((i) => i.provider === 'claude')?.status).toBe('openrouter-free');

    const emptyItems = inspectGoogleAccountReadiness({});
    expect(emptyItems.find((i) => i.provider === 'openrouter')?.status).toBe(
      'needs-google-registration',
    );
    expect(emptyItems.find((i) => i.provider === 'grok')?.status).toBe(
      'needs-google-registration',
    );
  });

  it('rotates to openrouter/free on HTTP 429 rate-limit and supports direct-to-free fallback', async () => {
    const seenModels: string[] = [];
    const mockFetch = vi.fn().mockImplementation(async (_url, init) => {
      const parsed = JSON.parse(String((init as RequestInit).body));
      seenModels.push(parsed.model);
      if (parsed.model === 'qwen/qwen3-coder:free') {
        return {
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          text: async () => 'Rate limit reached',
        };
      }
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: '免費容錯備援成功！' } }] }),
      };
    });

    const res = await callAIProvider({
      provider: 'openrouter',
      model: 'qwen/qwen3-coder:free',
      agentRole: 'coder',
      agentName: '青螯工程師',
      systemPrompt: 'sys',
      userPrompt: 'hi',
      credentials: { openrouter: { apiKey: 'sk-or-123' } },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(seenModels).toEqual(['qwen/qwen3-coder:free', 'openrouter/free']);
    expect(res).toMatchObject({
      provider: 'openrouter',
      model: 'openrouter/free',
      text: '免費容錯備援成功！',
    });

    const fallbackRes = await callAIProvider({
      provider: 'claude',
      model: 'claude-sonnet-4-20250514',
      agentRole: 'architect',
      agentName: '金甲架構師',
      systemPrompt: 'sys',
      userPrompt: 'arch',
      credentials: { openrouter: { apiKey: 'sk-or-123' } },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(fallbackRes.provider).toBe('openrouter');
    expect(fallbackRes.model).toBe('openrouter/free');
  });

  it('exchanges OpenRouter OAuth PKCE code for an API key', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ key: 'sk-or-v1-pkce-issued' }),
    });
    const key = await exchangeOpenRouterAuthCode(
      'auth-code-999',
      'verifier-abc',
      mockFetch as unknown as typeof fetch,
    );
    expect(key).toBe('sk-or-v1-pkce-issued');
    expect(mockFetch).toHaveBeenCalledWith(
      'https://openrouter.ai/api/v1/auth/keys',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});


