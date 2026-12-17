import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

const RUNTIME_CONFIG_KEY = 'lobster_office_firebase_config_v1';
const DEVICE_ID_KEY = 'lobster_office_device_id_v1';

export function loadFirebaseConfig(): FirebaseWebConfig | null {
  const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
  const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
  const envAuthDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined;
  const envAppId = import.meta.env.VITE_FIREBASE_APP_ID as string | undefined;

  if (envApiKey && envProjectId && envAuthDomain && envAppId) {
    return {
      apiKey: envApiKey,
      authDomain: envAuthDomain,
      projectId: envProjectId,
      storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) || undefined,
      messagingSenderId:
        (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) || undefined,
      appId: envAppId,
    };
  }

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseWebConfig>;
    if (parsed.apiKey && parsed.projectId && parsed.authDomain && parsed.appId) {
      return parsed as FirebaseWebConfig;
    }
  } catch {
    return null;
  }
  return null;
}

export function saveRuntimeFirebaseConfig(config: FirebaseWebConfig | null): void {
  if (typeof window === 'undefined') return;
  if (!config) {
    window.localStorage.removeItem(RUNTIME_CONFIG_KEY);
    return;
  }
  window.localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(config));
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server_device';
  let id = window.localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = `dev_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return '雲端節點';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return '📱 Android 手機端';
  if (/iPhone|iPad|iPod/i.test(ua)) return '📱 iOS 行動端';
  if (/Windows/i.test(ua)) return '💻 Windows 電腦端';
  if (/Mac OS X|Macintosh/i.test(ua)) return '💻 Mac 電腦端';
  return '🖥️ 桌面瀏覽器端';
}

export interface FirebaseRuntime {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  projectId: string;
}

let cachedRuntime: FirebaseRuntime | null = null;

export function getFirebaseRuntime(): FirebaseRuntime | null {
  if (cachedRuntime) return cachedRuntime;
  const config = loadFirebaseConfig();
  if (!config) return null;

  const existing = getApps()[0];
  const app = existing ?? initializeApp(config);
  const auth = getAuth(app);

  let db: Firestore;
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    db = getFirestore(app);
  }

  cachedRuntime = { app, auth, db, projectId: config.projectId };
  return cachedRuntime;
}

export async function signInWithGoogle(auth: Auth): Promise<void> {
  const provider = new GoogleAuthProvider();
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw err;
  }
}

export async function signOutUser(auth: Auth): Promise<void> {
  await signOut(auth);
}
