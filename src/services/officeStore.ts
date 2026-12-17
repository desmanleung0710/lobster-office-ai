import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import JSZip from 'jszip';
import {
  DEFAULT_AGENTS,
  PROVIDER_SPECS,
  STATE_META,
  type AIProviderId,
  type AgentBinding,
  type AgentWorkState,
  type DailyMemo,
  type GroupMessage,
  type LobsterAgent,
  type OfficeProject,
  type OfficeTask,
  type ProjectArtifact,
  type ProviderCredentialMap,
  type VaultDoc,
} from '../types/office';
import {
  detectDeviceLabel,
  getFirebaseRuntime,
  getOrCreateDeviceId,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import { callAIProvider } from './aiProviders';
import { runAutonomousWorkflow, type OrchestratorAdapter } from './orchestrator';
import {
  decryptCredentials,
  encryptCredentials,
  loadLocalCredentials,
  loadSyncPreference,
  saveLocalCredentials,
  saveSyncPreference,
} from './vault';

const LOCAL_STATE_KEY = 'lobster_office_local_workspace_v1';
const ACTIVE_PROJECT_ID = 'main_studio';

interface LocalWorkspaceSnapshot {
  project: OfficeProject;
  agents: LobsterAgent[];
  messages: GroupMessage[];
  tasks: OfficeTask[];
  artifacts: ProjectArtifact[];
  memos: DailyMemo[];
}

function createInitialProject(deviceId: string, deviceLabel: string): OfficeProject {
  const now = Date.now();
  return {
    id: ACTIVE_PROJECT_ID,
    title: '龍蝦工作室主專案',
    goal: '打造一個支援 Windows 與 Android 同步的像素風待辦與番茄鐘工具',
    phase: 'idle',
    round: 0,
    maxRounds: 8,
    runnerDeviceId: deviceId,
    runnerDeviceLabel: deviceLabel,
    runnerHeartbeatAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function createWelcomeMemo(): DailyMemo {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86400_000);
  const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(yesterday.getDate()).padStart(2, '0')}`;
  return {
    date: yStr,
    title: '昨日小記：龍蝦像素辦公室正式落成！',
    summary:
      '昨天我們 5 隻龍蝦搬進這間全新像素辦公室啦！咖啡機已經暖好機、伺服器閃燈正常，我們現在支援 Gemini、Claude、OpenAI、Grok、Grok Bot、Manus、OpenRouter 與 DeepSeek 自由切換，隨時等你下達新專案指令！',
    highlights: [
      '☕ 咖啡休息區、會議桌、開發工位、機房與 Bug 排查區全數就緒',
      '🤖 內建 8 大 AI 供應商＋免 Key 展示模式自由指派給每隻龍蝦',
      '📱 支援 Windows 電腦 PWA 與 Android 手機 PWA 雙端即時同步',
    ],
    completedCount: 3,
    updatedAt: Date.now(),
  };
}

function loadLocalWorkspace(deviceId: string, deviceLabel: string): LocalWorkspaceSnapshot {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LOCAL_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalWorkspaceSnapshot>;
        if (parsed.project && Array.isArray(parsed.agents) && parsed.agents.length > 0) {
          return {
            project: parsed.project,
            agents: parsed.agents,
            messages: parsed.messages ?? [],
            tasks: parsed.tasks ?? [],
            artifacts: parsed.artifacts ?? [],
            memos: parsed.memos?.length ? parsed.memos : [createWelcomeMemo()],
          };
        }
      }
    } catch {
      // ignore corrupted local snapshot
    }
  }
  return {
    project: createInitialProject(deviceId, deviceLabel),
    agents: DEFAULT_AGENTS.map((a) => ({ ...a, updatedAt: Date.now() })),
    messages: [
      {
        id: 'welcome_msg_1',
        senderId: 'pm-lobster',
        senderName: '紅龍總監',
        senderRole: 'PM 總監',
        senderType: 'agent',
        provider: 'demo',
        model: 'lobster-sim-v1',
        content:
          '歡迎來到 **龍蝦辦公室 AI**！🦞\n你可以在上方輸入任何想開發的專案目標並按下「開始專案開發」，看我們 5 隻龍蝦走到會議桌開會、寫程式、抓 Bug 並自動寫日報。\n也可以點右上角「AI 帳號中心」幫每隻龍蝦自由切換 **Gemini / Claude / GPT / Grok / Grok Bot / Manus / OpenRouter**！',
        replyTo: '',
        phase: 'idle',
        createdAt: Date.now(),
      },
    ],
    tasks: [],
    artifacts: [],
    memos: [createWelcomeMemo()],
  };
}

export function useOfficeStore() {
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const deviceLabel = useMemo(() => detectDeviceLabel(), []);
  const firebaseRuntime = useMemo(() => getFirebaseRuntime(), []);

  const initial = useMemo(
    () => loadLocalWorkspace(deviceId, deviceLabel),
    [deviceId, deviceLabel],
  );

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(Boolean(firebaseRuntime));
  const [syncStatus, setSyncStatus] = useState<'local' | 'connecting' | 'synced' | 'error'>(
    firebaseRuntime ? 'connecting' : 'local',
  );
  const [syncError, setSyncError] = useState<string>('');

  const [project, setProject] = useState<OfficeProject>(initial.project);
  const [agents, setAgents] = useState<LobsterAgent[]>(initial.agents);
  const [messages, setMessages] = useState<GroupMessage[]>(initial.messages);
  const [tasks, setTasks] = useState<OfficeTask[]>(initial.tasks);
  const [artifacts, setArtifacts] = useState<ProjectArtifact[]>(initial.artifacts);
  const [memos, setMemos] = useState<DailyMemo[]>(initial.memos);

  const [credentials, setCredentials] = useState<ProviderCredentialMap>(() =>
    loadLocalCredentials(),
  );
  const [cloudVaultDoc, setCloudVaultDoc] = useState<VaultDoc | null>(null);
  const [vaultSyncEnabled, setVaultSyncEnabled] = useState<boolean>(() => loadSyncPreference());
  const [isRunning, setIsRunning] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const stateRefs = useRef({ project, agents, messages, tasks, artifacts, memos });
  stateRefs.current = { project, agents, messages, tasks, artifacts, memos };

  // Persist local snapshot automatically when running in local mode or as offline cache
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const snap: LocalWorkspaceSnapshot = {
        project,
        agents,
        messages: messages.slice(-80),
        tasks,
        artifacts,
        memos,
      };
      window.localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(snap));
    } catch {
      // ignore quota errors
    }
  }, [project, agents, messages, tasks, artifacts, memos]);

  // Listen to Firebase Auth
  useEffect(() => {
    if (!firebaseRuntime) {
      setAuthLoading(false);
      setSyncStatus('local');
      return;
    }
    const unsub = onAuthStateChanged(firebaseRuntime.auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
      if (!nextUser) {
        setSyncStatus('local');
      }
    });
    return () => unsub();
  }, [firebaseRuntime]);

  // Helper to write to Firestore when authenticated (strictly matching firestore.rules schema!)
  const writeProjectDoc = useCallback(
    async (next: OfficeProject) => {
      setProject(next);
      if (!firebaseRuntime || !user) return;
      const ref = doc(firebaseRuntime.db, 'users', user.uid, 'projects', next.id);
      await setDoc(ref, {
        id: next.id,
        title: next.title.slice(0, 160),
        goal: next.goal.slice(0, 4000),
        phase: next.phase,
        round: Math.min(100, Math.max(0, Math.trunc(next.round))),
        maxRounds: Math.min(50, Math.max(1, Math.trunc(next.maxRounds))),
        runnerDeviceId: next.runnerDeviceId.slice(0, 128),
        runnerDeviceLabel: next.runnerDeviceLabel.slice(0, 128),
        runnerHeartbeatAt: Math.trunc(next.runnerHeartbeatAt),
        createdAt: Math.trunc(next.createdAt),
        updatedAt: Math.trunc(next.updatedAt),
      });
    },
    [firebaseRuntime, user],
  );

  const writeAgentDoc = useCallback(
    async (next: LobsterAgent) => {
      setAgents((prev) => prev.map((a) => (a.id === next.id ? next : a)));
      if (!firebaseRuntime || !user) return;
      const ref = doc(
        firebaseRuntime.db,
        'users',
        user.uid,
        'projects',
        ACTIVE_PROJECT_ID,
        'agents',
        next.id,
      );
      await setDoc(ref, {
        id: next.id,
        name: next.name.slice(0, 64),
        role: next.role,
        title: next.title.slice(0, 64),
        state: next.state,
        bubbleText: next.bubbleText.slice(0, 300),
        currentTask: next.currentTask.slice(0, 200),
        provider: next.provider.slice(0, 32),
        model: next.model.slice(0, 128),
        color: next.color.slice(0, 32),
        updatedAt: Math.trunc(next.updatedAt),
      });
    },
    [firebaseRuntime, user],
  );

  const writeMessageDoc = useCallback(
    async (next: GroupMessage) => {
      setMessages((prev) => [...prev.filter((m) => m.id !== next.id), next]);
      if (!firebaseRuntime || !user) return;
      const ref = doc(
        firebaseRuntime.db,
        'users',
        user.uid,
        'projects',
        ACTIVE_PROJECT_ID,
        'messages',
        next.id,
      );
      await setDoc(ref, {
        id: next.id,
        senderId: next.senderId.slice(0, 64),
        senderName: next.senderName.slice(0, 64),
        senderRole: next.senderRole.slice(0, 32),
        senderType: next.senderType,
        provider: next.provider.slice(0, 32),
        model: next.model.slice(0, 128),
        content: next.content.slice(0, 32000),
        replyTo: next.replyTo.slice(0, 64),
        phase: next.phase.slice(0, 32),
        createdAt: Math.trunc(next.createdAt),
      });
    },
    [firebaseRuntime, user],
  );

  const writeTaskDoc = useCallback(
    async (next: OfficeTask) => {
      setTasks((prev) => {
        const idx = prev.findIndex((t) => t.id === next.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = next;
          return copy;
        }
        return [...prev, next];
      });
      if (!firebaseRuntime || !user) return;
      const ref = doc(
        firebaseRuntime.db,
        'users',
        user.uid,
        'projects',
        ACTIVE_PROJECT_ID,
        'tasks',
        next.id,
      );
      await setDoc(ref, {
        id: next.id,
        title: next.title.slice(0, 200),
        description: next.description.slice(0, 2000),
        assigneeId: next.assigneeId.slice(0, 64),
        status: next.status,
        bugNotes: next.bugNotes.slice(0, 2000),
        updatedAt: Math.trunc(next.updatedAt),
      });
    },
    [firebaseRuntime, user],
  );

  const writeArtifactDoc = useCallback(
    async (next: ProjectArtifact) => {
      setArtifacts((prev) => {
        const idx = prev.findIndex((a) => a.id === next.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = next;
          return copy;
        }
        return [...prev, next];
      });
      if (!firebaseRuntime || !user) return;
      const ref = doc(
        firebaseRuntime.db,
        'users',
        user.uid,
        'projects',
        ACTIVE_PROJECT_ID,
        'artifacts',
        next.id,
      );
      await setDoc(ref, {
        id: next.id,
        path: next.path.slice(0, 256),
        language: next.language.slice(0, 32),
        content: next.content.slice(0, 100000),
        authorId: next.authorId.slice(0, 64),
        version: Math.min(1000, Math.max(1, Math.trunc(next.version))),
        updatedAt: Math.trunc(next.updatedAt),
      });
    },
    [firebaseRuntime, user],
  );

  const writeMemoDoc = useCallback(
    async (next: DailyMemo) => {
      setMemos((prev) => {
        const others = prev.filter((m) => m.date !== next.date);
        return [next, ...others].sort((a, b) => b.date.localeCompare(a.date));
      });
      if (!firebaseRuntime || !user) return;
      const ref = doc(firebaseRuntime.db, 'users', user.uid, 'memos', next.date);
      await setDoc(ref, {
        date: next.date.slice(0, 32),
        title: next.title.slice(0, 160),
        summary: next.summary.slice(0, 8000),
        highlights: next.highlights.slice(0, 20),
        completedCount: Math.min(10000, Math.max(0, Math.trunc(next.completedCount))),
        updatedAt: Math.trunc(next.updatedAt),
      });
    },
    [firebaseRuntime, user],
  );

  // Real-time Firestore subscriptions when signed in
  useEffect(() => {
    if (!firebaseRuntime || !user) return;
    setSyncStatus('connecting');
    setSyncError('');
    const { db } = firebaseRuntime;
    const uid = user.uid;

    const projectRef = doc(db, 'users', uid, 'projects', ACTIVE_PROJECT_ID);
    const unsubProject = onSnapshot(
      projectRef,
      (snap) => {
        if (snap.exists()) {
          setProject(snap.data() as OfficeProject);
        } else {
          void writeProjectDoc(stateRefs.current.project);
        }
        setSyncStatus('synced');
      },
      (err) => {
        setSyncStatus('error');
        setSyncError(err.message);
      },
    );

    const agentsRef = collection(db, 'users', uid, 'projects', ACTIVE_PROJECT_ID, 'agents');
    const unsubAgents = onSnapshot(agentsRef, (snap) => {
      if (snap.empty) {
        stateRefs.current.agents.forEach((a) => {
          void writeAgentDoc(a);
        });
      } else {
        const byId = new Map<string, LobsterAgent>();
        DEFAULT_AGENTS.forEach((d) => byId.set(d.id, d));
        snap.forEach((docSnap) => {
          const a = docSnap.data() as LobsterAgent;
          byId.set(a.id, a);
        });
        setAgents(Array.from(byId.values()));
      }
    });

    const msgQuery = query(
      collection(db, 'users', uid, 'projects', ACTIVE_PROJECT_ID, 'messages'),
      orderBy('createdAt', 'asc'),
    );
    const unsubMessages = onSnapshot(msgQuery, (snap) => {
      if (!snap.empty) {
        setMessages(snap.docs.map((d) => d.data() as GroupMessage));
      }
    });

    const tasksRef = collection(db, 'users', uid, 'projects', ACTIVE_PROJECT_ID, 'tasks');
    const unsubTasks = onSnapshot(tasksRef, (snap) => {
      setTasks(snap.docs.map((d) => d.data() as OfficeTask));
    });

    const artifactsRef = collection(db, 'users', uid, 'projects', ACTIVE_PROJECT_ID, 'artifacts');
    const unsubArtifacts = onSnapshot(artifactsRef, (snap) => {
      setArtifacts(snap.docs.map((d) => d.data() as ProjectArtifact));
    });

    const memosRef = collection(db, 'users', uid, 'memos');
    const unsubMemos = onSnapshot(memosRef, (snap) => {
      if (!snap.empty) {
        const list = snap.docs
          .map((d) => d.data() as DailyMemo)
          .sort((a, b) => b.date.localeCompare(a.date));
        setMemos(list);
      }
    });

    const vaultRef = doc(db, 'users', uid, 'settings', 'vault');
    const unsubVault = onSnapshot(vaultRef, (snap) => {
      if (snap.exists()) {
        const vdoc = snap.data() as VaultDoc;
        setCloudVaultDoc(vdoc);
        if (vdoc.agentBindings) {
          setAgents((prev) =>
            prev.map((a) => {
              const b = vdoc.agentBindings[a.id];
              return b ? { ...a, provider: b.provider, model: b.model } : a;
            }),
          );
        }
      }
    });

    return () => {
      unsubProject();
      unsubAgents();
      unsubMessages();
      unsubTasks();
      unsubArtifacts();
      unsubMemos();
      unsubVault();
    };
  }, [firebaseRuntime, user, writeAgentDoc, writeProjectDoc]);

  // Active runner heartbeat while workflow runs on this device
  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => {
      void writeProjectDoc({
        ...stateRefs.current.project,
        runnerDeviceId: deviceId,
        runnerDeviceLabel: deviceLabel,
        runnerHeartbeatAt: Date.now(),
        updatedAt: Date.now(),
      });
    }, 8000);
    return () => clearInterval(timer);
  }, [isRunning, deviceId, deviceLabel, writeProjectDoc]);

  const buildAdapter = useCallback((): OrchestratorAdapter => {
    return {
      getAgents: () => stateRefs.current.agents,
      getMessages: () => stateRefs.current.messages,
      getTasks: () => stateRefs.current.tasks,
      getArtifacts: () => stateRefs.current.artifacts,
      updateProject: async (patch) => {
        const next: OfficeProject = {
          ...stateRefs.current.project,
          ...patch,
          runnerDeviceId: deviceId,
          runnerDeviceLabel: deviceLabel,
          runnerHeartbeatAt: Date.now(),
          updatedAt: Date.now(),
        };
        await writeProjectDoc(next);
      },
      updateAgent: async (agentId, patch) => {
        const current = stateRefs.current.agents.find((a) => a.id === agentId);
        if (!current) return;
        await writeAgentDoc({ ...current, ...patch, updatedAt: Date.now() });
      },
      addMessage: async (msg) => {
        const full: GroupMessage = {
          ...msg,
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
        };
        await writeMessageDoc(full);
      },
      upsertTask: async (task) => {
        await writeTaskDoc(task);
      },
      upsertArtifact: async (art) => {
        await writeArtifactDoc(art);
      },
      saveMemo: async (memo) => {
        await writeMemoDoc(memo);
      },
    };
  }, [
    deviceId,
    deviceLabel,
    writeAgentDoc,
    writeArtifactDoc,
    writeMemoDoc,
    writeMessageDoc,
    writeProjectDoc,
    writeTaskDoc,
  ]);

  const startProject = useCallback(
    async (goalText: string) => {
      const goal = goalText.trim();
      if (!goal || isRunning) return;

      const controller = new AbortController();
      abortRef.current = controller;
      setIsRunning(true);

      const nextProject: OfficeProject = {
        ...stateRefs.current.project,
        title: goal.slice(0, 40),
        goal,
        phase: 'planning',
        round: 0,
        runnerDeviceId: deviceId,
        runnerDeviceLabel: deviceLabel,
        runnerHeartbeatAt: Date.now(),
        updatedAt: Date.now(),
      };
      await writeProjectDoc(nextProject);
      await writeMessageDoc({
        id: `msg_${Date.now()}_boss`,
        senderId: 'boss',
        senderName: '老闆（你）',
        senderRole: 'CEO',
        senderType: 'human',
        provider: '',
        model: '',
        content: `🚀 新專案啟動：**${goal}**`,
        replyTo: '',
        phase: 'planning',
        createdAt: Date.now(),
      });

      try {
        await runAutonomousWorkflow({
          project: nextProject,
          credentials,
          adapter: buildAdapter(),
          maxBugFixRetries: 2,
          signal: controller.signal,
        });
      } catch (err) {
        console.error('Workflow error:', err);
      } finally {
        setIsRunning(false);
        abortRef.current = null;
      }
    },
    [buildAdapter, credentials, deviceId, deviceLabel, isRunning, writeMessageDoc, writeProjectDoc],
  );

  const pauseWorkflow = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const sendHumanMessage = useCallback(
    async (content: string, targetAgentId?: string) => {
      const trimmed = content.trim();
      if (!trimmed) return;
      await writeMessageDoc({
        id: `msg_${Date.now()}_human`,
        senderId: 'boss',
        senderName: '董事長（你）',
        senderRole: 'CEO',
        senderType: 'human',
        provider: '',
        model: '',
        content: trimmed,
        replyTo: targetAgentId ?? '',
        phase: stateRefs.current.project.phase,
        createdAt: Date.now(),
      });

      // If no full team workflow is currently running, let the target AI (or PM in group room) reply directly!
      if (!isRunning) {
        const responder =
          (targetAgentId
            ? stateRefs.current.agents.find((a) => a.id === targetAgentId)
            : stateRefs.current.agents.find((a) => a.id === 'pm-lobster')) ??
          stateRefs.current.agents[0];
        if (!responder) return;
        await writeAgentDoc({
          ...responder,
          state: targetAgentId ? 'writing' : 'discussing',
          bubbleText: '收到董事長單獨指示，馬上回覆！',
          currentTask: targetAgentId ? '1 對 1 回覆董事長' : '回覆董事長',
          updatedAt: Date.now(),
        });
        try {
          const res = await callAIProvider({
            provider: responder.provider,
            model: responder.model,
            agentRole: responder.role,
            agentName: responder.name,
            systemPrompt: `你是「${responder.name}」（${responder.title}），位於你的私人獨立 3D 工作室內。董事長剛直接找你對話，請用繁體中文親切、專業且具體地回應。`,
            userPrompt: trimmed,
            history: stateRefs.current.messages.slice(-8).map((m) => ({
              role: m.senderType === 'human' ? 'user' : 'assistant',
              content: `[${m.senderName}]: ${m.content}`,
            })),
            credentials,
            projectGoal: stateRefs.current.project.goal,
          });
          await writeMessageDoc({
            id: `msg_${Date.now()}_reply_${responder.id}`,
            senderId: responder.id,
            senderName: responder.name,
            senderRole: responder.title,
            senderType: 'agent',
            provider: res.provider,
            model: res.model,
            content: res.text,
            replyTo: targetAgentId ? responder.id : 'boss',
            phase: stateRefs.current.project.phase,
            createdAt: Date.now(),
          });
          await writeAgentDoc({
            ...responder,
            state: 'idle',
            bubbleText: res.text.slice(0, 42),
            currentTask: '待命中',
            updatedAt: Date.now(),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await writeAgentDoc({
            ...responder,
            state: 'error',
            bubbleText: `連線錯誤：${msg.slice(0, 36)}`,
            updatedAt: Date.now(),
          });
        }
      }
    },
    [credentials, isRunning, writeAgentDoc, writeMessageDoc],
  );

  const setAgentManualState = useCallback(
    async (agentId: string, state: AgentWorkState, customBubble?: string) => {
      const target = stateRefs.current.agents.find((a) => a.id === agentId);
      if (!target) return;
      const meta = STATE_META[state];
      await writeAgentDoc({
        ...target,
        state,
        bubbleText: customBubble ?? `${meta.label}中...`,
        currentTask: meta.label,
        updatedAt: Date.now(),
      });
    },
    [writeAgentDoc],
  );

  const updateAgentBinding = useCallback(
    async (agentId: string, provider: AIProviderId, model?: string) => {
      const chosenModel = model || PROVIDER_SPECS[provider].defaultModel;
      const target = stateRefs.current.agents.find((a) => a.id === agentId);
      if (!target) return;
      await writeAgentDoc({
        ...target,
        provider,
        model: chosenModel,
        updatedAt: Date.now(),
      });

      if (firebaseRuntime && user) {
        const bindings: Record<string, AgentBinding> = {};
        stateRefs.current.agents.forEach((a) => {
          bindings[a.id] = {
            provider: a.id === agentId ? provider : a.provider,
            model: a.id === agentId ? chosenModel : a.model,
            enabled: true,
          };
        });
        const vaultRef = doc(firebaseRuntime.db, 'users', user.uid, 'settings', 'vault');
        const payload: VaultDoc = {
          ...(cloudVaultDoc?.encryptedVault
            ? {
                encryptedVault: cloudVaultDoc.encryptedVault,
                salt: cloudVaultDoc.salt,
                iv: cloudVaultDoc.iv,
              }
            : {}),
          syncEnabled: vaultSyncEnabled,
          agentBindings: bindings,
          updatedAt: Date.now(),
        };
        await setDoc(vaultRef, payload);
      }
    },
    [cloudVaultDoc, firebaseRuntime, user, vaultSyncEnabled, writeAgentDoc],
  );

  const saveAllCredentials = useCallback(
    async (nextCreds: ProviderCredentialMap, syncPin?: string) => {
      setCredentials(nextCreds);
      saveLocalCredentials(nextCreds);

      const shouldSync = Boolean(syncPin && syncPin.trim().length >= 4);
      setVaultSyncEnabled(shouldSync);
      saveSyncPreference(shouldSync);

      if (firebaseRuntime && user && shouldSync && syncPin) {
        const encrypted = await encryptCredentials(nextCreds, syncPin);
        const bindings: Record<string, AgentBinding> = {};
        stateRefs.current.agents.forEach((a) => {
          bindings[a.id] = { provider: a.provider, model: a.model, enabled: true };
        });
        const vaultRef = doc(firebaseRuntime.db, 'users', user.uid, 'settings', 'vault');
        await setDoc(vaultRef, {
          encryptedVault: encrypted.encryptedVault,
          salt: encrypted.salt,
          iv: encrypted.iv,
          syncEnabled: true,
          agentBindings: bindings,
          updatedAt: Date.now(),
        });
      }
    },
    [firebaseRuntime, user],
  );

  const unlockCloudVault = useCallback(
    async (pin: string) => {
      if (!cloudVaultDoc?.encryptedVault || !cloudVaultDoc.salt || !cloudVaultDoc.iv) {
        throw new Error('雲端目前沒有已加密的 API Key 保險庫');
      }
      const decrypted = await decryptCredentials(
        {
          encryptedVault: cloudVaultDoc.encryptedVault,
          salt: cloudVaultDoc.salt,
          iv: cloudVaultDoc.iv,
        },
        pin,
      );
      setCredentials(decrypted);
      saveLocalCredentials(decrypted);
      return decrypted;
    },
    [cloudVaultDoc],
  );

  const exportWorkspaceZip = useCallback(async () => {
    const zip = new JSZip();
    const { project: proj, artifacts: arts, messages: msgs, tasks: tks } = stateRefs.current;

    arts.forEach((art) => {
      zip.file(art.path.replace(/^\/+/, ''), art.content);
    });

    const transcript = [
      `# 🦞 龍蝦辦公室專案交付報告：${proj.title}`,
      '',
      `**目標**：${proj.goal}`,
      '',
      '## 任務清單',
      ...tks.map((t) => `- [${t.status === 'done' ? 'x' : ' '}] ${t.title}（${t.status}）`),
      '',
      '## 多 AI 群組討論紀錄',
      ...msgs.map((m) => `### ${m.senderName} (${m.provider || m.senderRole})\n${m.content}\n`),
    ].join('\n');

    zip.file('LOBSTER_OFFICE_REPORT.md', transcript);
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lobster-office-${Date.now()}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleSignIn = useCallback(async () => {
    if (!firebaseRuntime) {
      throw new Error('尚未填入 Firebase 專案設定，請先於「雲端同步設定」貼入 Firebase Web Config');
    }
    await signInWithGoogle(firebaseRuntime.auth);
  }, [firebaseRuntime]);

  const handleSignOut = useCallback(async () => {
    if (!firebaseRuntime) return;
    await signOutUser(firebaseRuntime.auth);
  }, [firebaseRuntime]);

  const isOtherDeviceRunning =
    project.phase !== 'idle' &&
    project.phase !== 'done' &&
    project.phase !== 'paused' &&
    project.runnerDeviceId !== deviceId &&
    Date.now() - project.runnerHeartbeatAt < 25_000;

  return {
    firebaseConfigured: Boolean(firebaseRuntime),
    firebaseProjectId: firebaseRuntime?.projectId ?? '',
    user,
    authLoading,
    syncStatus,
    syncError,
    deviceId,
    deviceLabel,
    isOtherDeviceRunning,
    project,
    agents,
    messages,
    tasks,
    artifacts,
    memos,
    credentials,
    cloudVaultDoc,
    vaultSyncEnabled,
    isRunning,
    startProject,
    pauseWorkflow,
    sendHumanMessage,
    setAgentManualState,
    updateAgentBinding,
    saveAllCredentials,
    unlockCloudVault,
    exportWorkspaceZip,
    handleSignIn,
    handleSignOut,
  };
}
