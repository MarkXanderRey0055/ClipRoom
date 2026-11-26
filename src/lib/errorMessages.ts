import type { FirestoreErrorInfo } from './firebase';

export type ErrorContext =
  | 'save-paste'
  | 'delete-paste'
  | 'create-paste'
  | 'create-lobby'
  | 'join-lobby'
  | 'rename-lobby'
  | 'delete-lobby'
  | 'leave-lobby'
  | 'load'
  | 'generic';

/**
 * Error whose message is explicitly written for display in the UI
 * (for example, client-side form validation messages).
 */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

interface ExtractedError {
  code: string;
  rawMessage: string;
  firestoreInfo: FirestoreErrorInfo | null;
}

export function parseFirestoreErrorInfo(error: unknown): FirestoreErrorInfo | null {
  if (!(error instanceof Error) || !error.message) return null;
  const trimmed = error.message.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<FirestoreErrorInfo>;
    if (
      parsed &&
      typeof parsed.error === 'string' &&
      typeof parsed.operationType === 'string'
    ) {
      return parsed as FirestoreErrorInfo;
    }
  } catch {
    return null;
  }
  return null;
}

function extractError(error: unknown): ExtractedError {
  const firestoreInfo = parseFirestoreErrorInfo(error);
  const explicitCode =
    typeof (error as { code?: unknown })?.code === 'string'
      ? ((error as { code: string }).code || '').toLowerCase()
      : '';
  const rawMessage = firestoreInfo
    ? firestoreInfo.error
    : error instanceof Error
      ? error.message
      : String(error ?? '');
  const lower = rawMessage.toLowerCase();

  let code = explicitCode;
  if (!code) {
    if (
      lower.includes('missing or insufficient permissions') ||
      lower.includes('permission-denied') ||
      lower.includes('permission_denied')
    ) {
      code = 'permission-denied';
    } else if (
      lower.includes('no document to update') ||
      lower.includes('not-found') ||
      lower.includes('not_found') ||
      lower.includes('document was not found')
    ) {
      code = 'not-found';
    } else if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
      code = 'resource-exhausted';
    } else if (
      lower.includes('client is offline') ||
      lower.includes('unavailable') ||
      lower.includes('failed to fetch') ||
      lower.includes('network') ||
      lower.includes("backend didn't respond") ||
      lower.includes('could not reach cloud firestore')
    ) {
      code = 'unavailable';
    } else if (lower.includes('deadline-exceeded') || lower.includes('timed out')) {
      code = 'deadline-exceeded';
    }
  }

  return { code, rawMessage, firestoreInfo };
}

export function isNotFoundError(error: unknown): boolean {
  return extractError(error).code === 'not-found';
}

export function isPermissionDeniedError(error: unknown): boolean {
  return extractError(error).code === 'permission-denied';
}

export function isQuotaError(error: unknown): boolean {
  const { code, rawMessage } = extractError(error);
  return code === 'resource-exhausted' || rawMessage.toLowerCase().includes('quota exceeded');
}

export function isReadUnitQuotaError(error: unknown): boolean {
  return extractError(error).rawMessage.includes(
    'Free daily read units per project (free tier database)'
  );
}

export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const { code } = extractError(error);
  return code === 'unavailable' || code === 'deadline-exceeded';
}

/**
 * Maps any thrown error (including JSON-serialized FirestoreErrorInfo or raw
 * FirebaseError instances) to a single plain-English sentence safe to display
 * in the UI. Full details are always kept in the browser console.
 */
export function getFriendlyErrorMessage(
  error: unknown,
  context: ErrorContext = 'generic'
): string {
  if (error instanceof UserFacingError) {
    return error.message;
  }

  const { code, firestoreInfo } = extractError(error);

  // Preserve full details in console if not already logged by handleFirestoreError
  if (!firestoreInfo) {
    console.error(`[Cliproom:${context}]`, error);
  }

  if (isQuotaError(error)) {
    return 'Daily database usage limit reached. Try again tomorrow.';
  }

  if (isNetworkError(error)) {
    switch (context) {
      case 'save-paste':
        return "Couldn't save, check your connection.";
      case 'create-paste':
        return "Couldn't create paste, check your connection.";
      case 'delete-paste':
        return "Couldn't delete paste, check your connection.";
      case 'create-lobby':
        return "Couldn't create lobby, check your connection.";
      case 'join-lobby':
        return "Couldn't join lobby, check your connection.";
      case 'rename-lobby':
        return "Couldn't save the lobby name, check your connection.";
      case 'delete-lobby':
        return "Couldn't delete the lobby, check your connection.";
      case 'leave-lobby':
        return "Couldn't leave the lobby, check your connection.";
      case 'load':
      case 'generic':
      default:
        return "Couldn't reach Cliproom, check your connection.";
    }
  }

  if (code === 'not-found') {
    switch (context) {
      case 'save-paste':
      case 'delete-paste':
        return 'That paste was already deleted.';
      case 'join-lobby':
        return 'No lobby with that code.';
      case 'rename-lobby':
      case 'delete-lobby':
      case 'leave-lobby':
        return 'That lobby no longer exists.';
      default:
        return 'That item could not be found.';
    }
  }

  if (code === 'permission-denied') {
    switch (context) {
      case 'join-lobby':
        return 'No lobby with that code.';
      case 'create-lobby':
        return 'That lobby code is already in use. Regenerate a new code and try again.';
      case 'rename-lobby':
        return 'Only the lobby owner can rename this lobby.';
      case 'delete-lobby':
        return 'Only the lobby owner can delete this lobby.';
      case 'save-paste':
        return "Couldn't save because you no longer have access to this lobby.";
      case 'create-paste':
        return "Couldn't create paste because this lobby is no longer accessible.";
      case 'delete-paste':
        return "Couldn't delete paste because this lobby is no longer accessible.";
      default:
        return "You don't have permission to complete that action.";
    }
  }

  switch (context) {
    case 'save-paste':
      return "Couldn't save, check your connection.";
    case 'create-paste':
      return "Couldn't create a new paste. Please try again.";
    case 'delete-paste':
      return "Couldn't delete this paste. Please try again.";
    case 'create-lobby':
      return "Couldn't create the lobby. Try regenerating the code and try again.";
    case 'join-lobby':
      return "Couldn't join that lobby. Check the code and try again.";
    case 'rename-lobby':
      return "Couldn't save the lobby name. Please try again.";
    case 'delete-lobby':
      return "Couldn't delete the lobby. Please try again.";
    case 'leave-lobby':
      return "Couldn't leave the lobby. Please try again.";
    case 'load':
      return "Couldn't load your workspace. Reload to try again.";
    case 'generic':
    default:
      return 'Something went wrong. Please reload and try again.';
  }
}
