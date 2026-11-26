import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  buildFirestoreErrorInfo,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { isPermissionDeniedError, UserFacingError } from './errorMessages';
import {
  generatePasteId,
  isValidLobbyId,
  normalizeLobbyId,
  sanitizeContent,
  sanitizeDisplayName,
  sanitizeLobbyName,
  sanitizeTitle,
  VALIDATION_LIMITS,
} from './validation';
import type { Identity, Lobby, SyntaxMode } from '../types';

export interface CreateLobbyInput {
  lobbyId: string;
  name: string;
  user: Identity;
}

export async function createLobby({
  lobbyId: rawLobbyId,
  name,
  user,
}: CreateLobbyInput): Promise<string> {
  const lobbyId = normalizeLobbyId(rawLobbyId);
  if (!isValidLobbyId(lobbyId)) {
    throw new UserFacingError(
      `Lobby code must be ${VALIDATION_LIMITS.LOBBY_ID_MIN}–${VALIDATION_LIMITS.LOBBY_ID_MAX} characters using letters, numbers, hyphens, or underscores.`
    );
  }
  const cleanName = sanitizeLobbyName(name);
  const displayName = sanitizeDisplayName(user.displayName);

  const lobbyRef = doc(db, 'lobbies', lobbyId);
  const memberRef = doc(db, 'lobbies', lobbyId, 'members', user.uid);
  const linkRef = doc(db, 'users', user.uid, 'lobbyLinks', lobbyId);

  const batch = writeBatch(db);
  batch.set(lobbyRef, {
    lobbyId,
    name: cleanName,
    ownerId: user.uid,
    ownerName: displayName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef, {
    userId: user.uid,
    displayName,
    lobbyId,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });
  batch.set(linkRef, {
    userId: user.uid,
    lobbyId,
    lobbyName: cleanName,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return lobbyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lobbies/${lobbyId}`);
  }
}

export type JoinLobbyResult =
  | { ok: true; lobbyId: string }
  | { ok: false; message: string };

export async function joinLobby(params: {
  lobbyId: string;
  user: Identity;
}): Promise<JoinLobbyResult> {
  const lobbyId = normalizeLobbyId(params.lobbyId);
  const { user } = params;

  if (!isValidLobbyId(lobbyId)) {
    return {
      ok: false,
      message: 'Enter a valid lobby code (letters, numbers, hyphens, or underscores).',
    };
  }

  const memberPath = `lobbies/${lobbyId}/members/${user.uid}`;
  const lobbyPath = `lobbies/${lobbyId}`;
  const linkPath = `users/${user.uid}/lobbyLinks/${lobbyId}`;

  // Reopen a lobby the user already belongs to
  let existingMember = false;
  let existingRole: 'owner' | 'member' = 'member';
  try {
    const memberSnap = await getDoc(doc(db, 'lobbies', lobbyId, 'members', user.uid));
    if (memberSnap.exists()) {
      existingMember = true;
      existingRole = memberSnap.data().role === 'owner' ? 'owner' : 'member';
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, memberPath);
  }

  if (existingMember) {
    let lobbySnap;
    try {
      lobbySnap = await getDoc(doc(db, 'lobbies', lobbyId));
    } catch (error) {
      // When a lobby was deleted, orphaned member docs still exist and reading the
      // missing parent lobby fails security-rule evaluation with permission-denied.
      if (isPermissionDeniedError(error)) {
        console.warn(
          'Reopen lobby rejected (lobby deleted):',
          JSON.stringify(buildFirestoreErrorInfo(error, OperationType.GET, lobbyPath))
        );
        return { ok: false, message: 'No lobby with that code.' };
      }
      handleFirestoreError(error, OperationType.GET, lobbyPath);
    }

    if (!lobbySnap.exists()) {
      return { ok: false, message: 'No lobby with that code.' };
    }

    const lobbyData = lobbySnap.data() as Lobby;

    // Ensure sidebar bookmark exists
    try {
      const linkRef = doc(db, 'users', user.uid, 'lobbyLinks', lobbyId);
      const linkSnap = await getDoc(linkRef);
      if (!linkSnap.exists()) {
        await setDoc(linkRef, {
          userId: user.uid,
          lobbyId,
          lobbyName: sanitizeLobbyName(lobbyData.name),
          role: existingRole,
          joinedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, linkPath);
    }

    return { ok: true, lobbyId };
  }

  // Not yet a member: Firestore Rules grant membership only if /lobbies/{lobbyId} exists
  const displayName = sanitizeDisplayName(user.displayName);
  try {
    await setDoc(doc(db, 'lobbies', lobbyId, 'members', user.uid), {
      userId: user.uid,
      displayName,
      lobbyId,
      role: 'member',
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      console.warn(
        'Join lobby rejected by security rules:',
        JSON.stringify(buildFirestoreErrorInfo(error, OperationType.CREATE, memberPath))
      );
      return { ok: false, message: 'No lobby with that code.' };
    }
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }

  // Membership granted — read lobby metadata and bookmark in user's sidebar
  let lobbyData: Lobby;
  try {
    const lobbySnap = await getDoc(doc(db, 'lobbies', lobbyId));
    if (!lobbySnap.exists()) {
      return { ok: false, message: 'No lobby with that code.' };
    }
    lobbyData = lobbySnap.data() as Lobby;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      console.warn(
        'Lobby read rejected after join:',
        JSON.stringify(buildFirestoreErrorInfo(error, OperationType.GET, lobbyPath))
      );
      return { ok: false, message: 'No lobby with that code.' };
    }
    handleFirestoreError(error, OperationType.GET, lobbyPath);
  }

  try {
    await setDoc(doc(db, 'users', user.uid, 'lobbyLinks', lobbyId), {
      userId: user.uid,
      lobbyId,
      lobbyName: sanitizeLobbyName(lobbyData.name),
      role: 'member',
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, linkPath);
  }

  return { ok: true, lobbyId };
}

export async function renameLobby(params: {
  lobbyId: string;
  name: string;
  user: Identity;
}): Promise<void> {
  const lobbyId = normalizeLobbyId(params.lobbyId);
  const cleanName = sanitizeLobbyName(params.name);

  const lobbyPath = `lobbies/${lobbyId}`;
  try {
    await updateDoc(doc(db, 'lobbies', lobbyId), {
      name: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, lobbyPath);
  }

  const linkPath = `users/${params.user.uid}/lobbyLinks/${lobbyId}`;
  try {
    await updateDoc(doc(db, 'users', params.user.uid, 'lobbyLinks', lobbyId), {
      lobbyName: cleanName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, linkPath);
  }
}

export async function syncLobbyLinkName(params: {
  userId: string;
  lobbyId: string;
  lobbyName: string;
}): Promise<void> {
  const linkPath = `users/${params.userId}/lobbyLinks/${params.lobbyId}`;
  try {
    await updateDoc(doc(db, 'users', params.userId, 'lobbyLinks', params.lobbyId), {
      lobbyName: sanitizeLobbyName(params.lobbyName),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, linkPath);
  }
}

export async function deleteLobby(params: {
  lobbyId: string;
  user: Identity;
}): Promise<void> {
  const lobbyId = normalizeLobbyId(params.lobbyId);
  const pastesPath = `lobbies/${lobbyId}/pastes`;

  // 1. Delete all pastes while parent lobby still exists (required by Master Gate)
  try {
    const q = query(
      collection(db, 'lobbies', lobbyId, 'pastes'),
      where('lobbyId', '==', lobbyId)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const chunks: (typeof snap.docs)[] = [];
      for (let i = 0; i < snap.docs.length; i += 400) {
        chunks.push(snap.docs.slice(i, i + 400));
      }
      for (const chunk of chunks) {
        const batch = writeBatch(db);
        chunk.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, pastesPath);
  }

  // 2. Delete owner membership, sidebar link, and parent lobby document
  const lobbyPath = `lobbies/${lobbyId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'lobbies', lobbyId, 'members', params.user.uid));
    batch.delete(doc(db, 'users', params.user.uid, 'lobbyLinks', lobbyId));
    batch.delete(doc(db, 'lobbies', lobbyId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, lobbyPath);
  }
}

export async function leaveLobby(params: {
  lobbyId: string;
  user: Identity;
}): Promise<void> {
  const lobbyId = normalizeLobbyId(params.lobbyId);
  const path = `lobbies/${lobbyId}/members/${params.user.uid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'lobbies', lobbyId, 'members', params.user.uid));
    batch.delete(doc(db, 'users', params.user.uid, 'lobbyLinks', lobbyId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeLobbyLink(params: {
  lobbyId: string;
  user: Identity;
}): Promise<void> {
  const lobbyId = normalizeLobbyId(params.lobbyId);
  const path = `users/${params.user.uid}/lobbyLinks/${lobbyId}`;
  try {
    await deleteDoc(doc(db, 'users', params.user.uid, 'lobbyLinks', lobbyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createPaste(params: {
  lobbyId: string;
  title?: string;
  content?: string;
  syntaxMode?: SyntaxMode;
  user: Identity;
}): Promise<string> {
  const lobbyId = normalizeLobbyId(params.lobbyId);
  const pasteId = generatePasteId();
  const displayName = sanitizeDisplayName(params.user.displayName);
  const pastePath = `lobbies/${lobbyId}/pastes/${pasteId}`;

  try {
    await setDoc(doc(db, 'lobbies', lobbyId, 'pastes', pasteId), {
      pasteId,
      lobbyId,
      title: sanitizeTitle(params.title ?? ''),
      content: sanitizeContent(params.content ?? ''),
      syntaxMode: params.syntaxMode ?? 'code',
      authorId: params.user.uid,
      authorName: displayName,
      lastEditedById: params.user.uid,
      lastEditedByName: displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return pasteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, pastePath);
  }
}

export async function updatePaste(params: {
  lobbyId: string;
  pasteId: string;
  title: string;
  content: string;
  syntaxMode: SyntaxMode;
  user: Identity;
}): Promise<void> {
  const lobbyId = normalizeLobbyId(params.lobbyId);
  const pastePath = `lobbies/${lobbyId}/pastes/${params.pasteId}`;
  const displayName = sanitizeDisplayName(params.user.displayName);

  try {
    await updateDoc(doc(db, 'lobbies', lobbyId, 'pastes', params.pasteId), {
      title: sanitizeTitle(params.title),
      content: sanitizeContent(params.content),
      syntaxMode: params.syntaxMode,
      lastEditedById: params.user.uid,
      lastEditedByName: displayName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, pastePath);
  }
}

export async function deletePaste(params: {
  lobbyId: string;
  pasteId: string;
}): Promise<void> {
  const lobbyId = normalizeLobbyId(params.lobbyId);
  const pastePath = `lobbies/${lobbyId}/pastes/${params.pasteId}`;
  try {
    await deleteDoc(doc(db, 'lobbies', lobbyId, 'pastes', params.pasteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, pastePath);
  }
}
