import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, afterEach, beforeAll, describe, it } from 'vitest';

const PROJECT_ID = 'cliproom-rules-test';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

let testEnv: RulesTestEnvironment;

function parseEmulatorHost(): { host: string; port: number } {
  const raw = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
  const [host, portStr] = raw.split(':');
  return { host: host || '127.0.0.1', port: Number(portStr) || 8080 };
}

async function seedLobby(lobbyId: string, ownerId: string, ownerName = 'Owner') {
  const ownerDb = testEnv.authenticatedContext(ownerId).firestore();
  const batch = writeBatch(ownerDb);
  batch.set(doc(ownerDb, 'lobbies', lobbyId), {
    lobbyId,
    name: 'Shared Room',
    ownerId,
    ownerName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(ownerDb, 'lobbies', lobbyId, 'members', ownerId), {
    userId: ownerId,
    displayName: ownerName,
    lobbyId,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(ownerDb, 'users', ownerId, 'lobbyLinks', lobbyId), {
    userId: ownerId,
    lobbyId,
    lobbyName: 'Shared Room',
    role: 'owner',
    joinedAt: serverTimestamp(),
  });
  await assertSucceeds(batch.commit());
}

beforeAll(async () => {
  const { host, port } = parseEmulatorHost();
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host,
      port,
      rules: fs.readFileSync(RULES_PATH, 'utf8'),
    },
  });
});

afterEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe('Cliproom Firestore security rules', () => {
  it('rejects unauthenticated reads and writes', async () => {
    await seedLobby('K7P-492M', 'owner_1');
    const unauthDb = testEnv.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(unauthDb, 'lobbies', 'K7P-492M')));
    await assertFails(
      setDoc(doc(unauthDb, 'lobbies', 'NEW-1234'), {
        lobbyId: 'NEW-1234',
        name: 'Anon Fail',
        ownerId: 'anon',
        ownerName: 'Guest',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows atomic lobby creation and rejects orphaned lobby creation', async () => {
    await seedLobby('K7P-492M', 'owner_1', 'Alex');

    const ownerDb = testEnv.authenticatedContext('owner_1').firestore();
    await assertFails(
      setDoc(doc(ownerDb, 'lobbies', 'ORPHAN-1'), {
        lobbyId: 'ORPHAN-1',
        name: 'Orphan',
        ownerId: 'owner_1',
        ownerName: 'Alex',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows joining an existing lobby with a valid code', async () => {
    await seedLobby('K7P-492M', 'owner_1', 'Alex');
    const guestDb = testEnv.authenticatedContext('guest_2').firestore();

    await assertSucceeds(
      setDoc(doc(guestDb, 'lobbies', 'K7P-492M', 'members', 'guest_2'), {
        userId: 'guest_2',
        displayName: 'Phone',
        lobbyId: 'K7P-492M',
        role: 'member',
        joinedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(getDoc(doc(guestDb, 'lobbies', 'K7P-492M')));
    await assertSucceeds(
      setDoc(doc(guestDb, 'users', 'guest_2', 'lobbyLinks', 'K7P-492M'), {
        userId: 'guest_2',
        lobbyId: 'K7P-492M',
        lobbyName: 'Shared Room',
        role: 'member',
        joinedAt: serverTimestamp(),
      })
    );
  });

  it('rejects joining an unknown lobby code', async () => {
    const guestDb = testEnv.authenticatedContext('guest_2').firestore();

    await assertFails(
      setDoc(doc(guestDb, 'lobbies', 'NOPE-999', 'members', 'guest_2'), {
        userId: 'guest_2',
        displayName: 'Phone',
        lobbyId: 'NOPE-999',
        role: 'member',
        joinedAt: serverTimestamp(),
      })
    );
  });

  it('rejects self-assigning owner role when joining an existing lobby', async () => {
    await seedLobby('K7P-492M', 'owner_1', 'Alex');
    const guestDb = testEnv.authenticatedContext('guest_2').firestore();

    await assertFails(
      setDoc(doc(guestDb, 'lobbies', 'K7P-492M', 'members', 'guest_2'), {
        userId: 'guest_2',
        displayName: 'Hijacker',
        lobbyId: 'K7P-492M',
        role: 'owner',
        joinedAt: serverTimestamp(),
      })
    );
  });

  it('prevents non-owners from renaming or deleting a lobby, while allowing the owner', async () => {
    await seedLobby('K7P-492M', 'owner_1', 'Alex');

    const guestDb = testEnv.authenticatedContext('guest_2').firestore();
    await assertSucceeds(
      setDoc(doc(guestDb, 'lobbies', 'K7P-492M', 'members', 'guest_2'), {
        userId: 'guest_2',
        displayName: 'Phone',
        lobbyId: 'K7P-492M',
        role: 'member',
        joinedAt: serverTimestamp(),
      })
    );

    // Non-owner cannot rename or delete
    await assertFails(
      updateDoc(doc(guestDb, 'lobbies', 'K7P-492M'), {
        name: 'Hijacked Name',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(guestDb, 'lobbies', 'K7P-492M')));

    // Owner can rename and delete
    const ownerDb = testEnv.authenticatedContext('owner_1').firestore();
    await assertSucceeds(
      updateDoc(doc(ownerDb, 'lobbies', 'K7P-492M'), {
        name: 'Renamed Room',
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(doc(ownerDb, 'lobbies', 'K7P-492M')));
  });

  it('enforces paste membership, immutability, server timestamps, and schema limits', async () => {
    await seedLobby('K7P-492M', 'owner_1', 'Alex');

    const outsiderDb = testEnv.authenticatedContext('outsider_9').firestore();
    await assertFails(
      setDoc(doc(outsiderDb, 'lobbies', 'K7P-492M', 'pastes', 'p_out'), {
        pasteId: 'p_out',
        lobbyId: 'K7P-492M',
        title: 'Sneak',
        content: 'Blocked',
        syntaxMode: 'code',
        authorId: 'outsider_9',
        authorName: 'Outsider',
        lastEditedById: 'outsider_9',
        lastEditedByName: 'Outsider',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    const ownerDb = testEnv.authenticatedContext('owner_1').firestore();
    await assertSucceeds(
      setDoc(doc(ownerDb, 'lobbies', 'K7P-492M', 'pastes', 'p_1'), {
        pasteId: 'p_1',
        lobbyId: 'K7P-492M',
        title: 'Initial',
        content: 'Hello world',
        syntaxMode: 'code',
        authorId: 'owner_1',
        authorName: 'Alex',
        lastEditedById: 'owner_1',
        lastEditedByName: 'Alex',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Join as member and collaboratively edit
    const guestDb = testEnv.authenticatedContext('guest_2').firestore();
    await assertSucceeds(
      setDoc(doc(guestDb, 'lobbies', 'K7P-492M', 'members', 'guest_2'), {
        userId: 'guest_2',
        displayName: 'Phone',
        lobbyId: 'K7P-492M',
        role: 'member',
        joinedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      updateDoc(doc(guestDb, 'lobbies', 'K7P-492M', 'pastes', 'p_1'), {
        title: 'Edited on Phone',
        content: 'Updated text',
        syntaxMode: 'plain',
        lastEditedById: 'guest_2',
        lastEditedByName: 'Phone',
        updatedAt: serverTimestamp(),
      })
    );

    // Reject immutable field tampering (authorId)
    await assertFails(
      updateDoc(doc(guestDb, 'lobbies', 'K7P-492M', 'pastes', 'p_1'), {
        authorId: 'guest_2',
        lastEditedById: 'guest_2',
        lastEditedByName: 'Phone',
        updatedAt: serverTimestamp(),
      })
    );

    // Reject client-forged timestamp
    await assertFails(
      setDoc(doc(ownerDb, 'lobbies', 'K7P-492M', 'pastes', 'p_forged'), {
        pasteId: 'p_forged',
        lobbyId: 'K7P-492M',
        title: 'Forged',
        content: 'Backdated',
        syntaxMode: 'code',
        authorId: 'owner_1',
        authorName: 'Alex',
        lastEditedById: 'owner_1',
        lastEditedByName: 'Alex',
        createdAt: Timestamp.fromMillis(1700000000000),
        updatedAt: serverTimestamp(),
      })
    );

    // Reject legacy password shadow field on lobby create
    const shadowBatch = writeBatch(ownerDb);
    shadowBatch.set(doc(ownerDb, 'lobbies', 'SHAD-01'), {
      lobbyId: 'SHAD-01',
      name: 'Shadow Test',
      password: 'should-fail',
      ownerId: 'owner_1',
      ownerName: 'Alex',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    shadowBatch.set(doc(ownerDb, 'lobbies', 'SHAD-01', 'members', 'owner_1'), {
      userId: 'owner_1',
      displayName: 'Alex',
      lobbyId: 'SHAD-01',
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    await assertFails(shadowBatch.commit());
  });
});
