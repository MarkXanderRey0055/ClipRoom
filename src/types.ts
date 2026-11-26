import type { Timestamp } from 'firebase/firestore';

export interface Identity {
  uid: string;
  displayName: string | null;
}

export type LobbyRole = 'owner' | 'member';
export type SyntaxMode = 'code' | 'plain';

export interface Lobby {
  lobbyId: string;
  name: string;
  ownerId: string;
  ownerName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface LobbyMember {
  userId: string;
  displayName: string;
  lobbyId: string;
  role: LobbyRole;
  joinedAt: Timestamp | null;
}

export interface Paste {
  pasteId: string;
  lobbyId: string;
  title: string;
  content: string;
  syntaxMode: SyntaxMode;
  authorId: string;
  authorName: string;
  lastEditedById: string;
  lastEditedByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserLobbyLink {
  userId: string;
  lobbyId: string;
  lobbyName: string;
  role: LobbyRole;
  joinedAt: Timestamp | null;
}
