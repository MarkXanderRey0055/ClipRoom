import type { Timestamp } from 'firebase/firestore';

// Synchronized verbatim with firebase-blueprint.json and firestore.rules
export const VALIDATION_LIMITS = {
  LOBBY_ID_MIN: 3,
  LOBBY_ID_MAX: 32,
  LOBBY_ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  LOBBY_NAME_MIN: 1,
  LOBBY_NAME_MAX: 80,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 24,
  TITLE_MAX: 120,
  CONTENT_MAX: 200000,
} as const;

const LOBBY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += LOBBY_ALPHABET[bytes[i] % LOBBY_ALPHABET.length];
  }
  return out;
}

export function generateLobbyId(): string {
  return `${randomChars(3)}-${randomChars(4)}`;
}

export function generatePasteId(): string {
  const ts = Date.now().toString(36);
  const rand = randomChars(6).toLowerCase();
  return `p_${ts}_${rand}`;
}

export function normalizeLobbyId(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidLobbyId(id: string): boolean {
  return (
    id.length >= VALIDATION_LIMITS.LOBBY_ID_MIN &&
    id.length <= VALIDATION_LIMITS.LOBBY_ID_MAX &&
    VALIDATION_LIMITS.LOBBY_ID_PATTERN.test(id)
  );
}

export function sanitizeDisplayName(name: string | null | undefined): string {
  const cleaned = (name ?? '').trim().slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX);
  return cleaned.length >= VALIDATION_LIMITS.DISPLAY_NAME_MIN ? cleaned : 'Guest';
}

export function sanitizeLobbyName(name: string): string {
  const cleaned = name.trim().slice(0, VALIDATION_LIMITS.LOBBY_NAME_MAX);
  return cleaned.length >= VALIDATION_LIMITS.LOBBY_NAME_MIN ? cleaned : 'Untitled Lobby';
}

export function sanitizeTitle(title: string): string {
  return title.slice(0, VALIDATION_LIMITS.TITLE_MAX);
}

export function sanitizeContent(content: string): string {
  return content.slice(0, VALIDATION_LIMITS.CONTENT_MAX);
}

export function countLines(text: string): number {
  if (!text) return 0;
  return text.split(/\r\n|\r|\n/).length;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatBytes(text: string): string {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
}

export function formatRelativeTime(timestamp: Timestamp | null | undefined): string {
  if (!timestamp) return 'Just now';
  const date = timestamp.toDate();
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
