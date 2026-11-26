# Cliproom Firestore Security Specification

## 1. Data Invariants & Relationship Mapping

1. **Master Source of Truth**: `/lobbies/{lobbyId}` is the parent resource. Access to `/lobbies/{lobbyId}` and its `/pastes/{pasteId}` subcollection is gated by membership in `/lobbies/{lobbyId}/members/{request.auth.uid}` and existence of the parent lobby document.
2. **Code-Gated Join**: The lobby code (`lobbyId`) is the sole access secret. An authenticated user cannot read a lobby or its pastes until they create `/lobbies/{lobbyId}/members/{request.auth.uid}` with `role: "member"`, which succeeds only when `/lobbies/{lobbyId}` exists.
3. **Atomic Lobby Creation**: A `/lobbies/{lobbyId}` document cannot be created without atomically creating the owner's membership document `/lobbies/{lobbyId}/members/{request.auth.uid}` (`existsAfter`).
4. **Owner-Only Lobby Rename & Delete**: Only the authenticated identity whose UID equals `existing().ownerId` can rename (`name`, `updatedAt`) or delete `/lobbies/{lobbyId}`.
5. **No Self-Assigned Owner Role**: Joining an existing lobby via `/lobbies/{lobbyId}/members/{memberId}` strictly requires `role == "member"`.
6. **Collaborative Paste Access**: Any lobby member may read, create, edit, or delete pastes in `/lobbies/{lobbyId}/pastes/{pasteId}`, while `pasteId`, `lobbyId`, `authorId`, `authorName`, and `createdAt` remain immutable after creation.
7. **Temporal Integrity**: All `createdAt`, `updatedAt`, and `joinedAt` timestamps must strictly equal `request.time`.
8. **Strict Boundaries & Path Hardening**: Every document ID matches `^[a-zA-Z0-9_\-]+$`, display names are capped at 24 characters, and no password or PII fields exist in the schema.

## 2. Covered Rules Test Scenarios (`firestore.rules.test.ts`)

| # | Scenario | Expected Result |
|---|----------|-----------------|
| 1 | Unauthenticated user reads or creates a lobby | `PERMISSION_DENIED` |
| 2 | Owner atomically creates lobby + owner member + sidebar link | `ALLOWED` |
| 3 | Creating an orphaned lobby without owner member doc in the same batch | `PERMISSION_DENIED` |
| 4 | Another user joins an existing lobby with a valid code (`role: "member"`) | `ALLOWED` |
| 5 | Joining an unknown / non-existent lobby code | `PERMISSION_DENIED` |
| 6 | Self-assigning `role: "owner"` when joining an existing lobby | `PERMISSION_DENIED` |
| 7 | Non-owner member attempts to rename or delete a lobby | `PERMISSION_DENIED` |
| 8 | Owner renames and deletes their own lobby | `ALLOWED` |
| 9 | Non-member attempts to read or create pastes in a lobby | `PERMISSION_DENIED` |
| 10 | Member creates, edits, and deletes a paste; immutable fields (`authorId`, `createdAt`, etc.) cannot be modified | Valid ops `ALLOWED`, immutable tampering `PERMISSION_DENIED` |
| 11 | Shadow fields (including legacy `password`) or client-forged timestamps | `PERMISSION_DENIED` |
| 12 | Oversized display name (> 24 chars) or title (> 120 chars) | `PERMISSION_DENIED` |
