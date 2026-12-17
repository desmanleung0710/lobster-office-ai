import type { ProviderCredentialMap } from '../types/office';

const LOCAL_CREDS_KEY = 'lobster_office_credentials_v1';
const LOCAL_PIN_HINT_KEY = 'lobster_office_sync_enabled_v1';

export interface EncryptedVaultPayload {
  encryptedVault: string;
  salt: string;
  iv: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Encrypt user's BYOK API keys client-side before optional Firestore cross-device sync
 */
export async function encryptCredentials(
  creds: ProviderCredentialMap,
  pin: string,
): Promise<EncryptedVaultPayload> {
  if (!pin || pin.trim().length < 4) {
    throw new Error('同步 PIN 碼至少需要 4 個字元');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(pin.trim(), salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(creds));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintext,
  );
  return {
    encryptedVault: bytesToBase64(new Uint8Array(cipherBuf)),
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
  };
}

/**
 * Decrypt API keys synced from Firestore using the user's sync PIN
 */
export async function decryptCredentials(
  payload: EncryptedVaultPayload,
  pin: string,
): Promise<ProviderCredentialMap> {
  if (!pin || pin.trim().length < 4) {
    throw new Error('請輸入至少 4 位數的同步 PIN 碼');
  }
  try {
    const salt = base64ToBytes(payload.salt);
    const iv = base64ToBytes(payload.iv);
    const cipherBytes = base64ToBytes(payload.encryptedVault);
    const key = await deriveAesKey(pin.trim(), salt);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipherBytes as BufferSource,
    );
    const decoded = new TextDecoder().decode(plainBuf);
    return JSON.parse(decoded) as ProviderCredentialMap;
  } catch {
    throw new Error('PIN 碼錯誤或密文格式無效，無法解密雲端保險庫');
  }
}

export function loadLocalCredentials(): ProviderCredentialMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_CREDS_KEY);
    return raw ? (JSON.parse(raw) as ProviderCredentialMap) : {};
  } catch {
    return {};
  }
}

export function saveLocalCredentials(creds: ProviderCredentialMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_CREDS_KEY, JSON.stringify(creds));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSyncPreference(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(LOCAL_PIN_HINT_KEY) === 'true';
}

export function saveSyncPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LOCAL_PIN_HINT_KEY, enabled ? 'true' : 'false');
}
