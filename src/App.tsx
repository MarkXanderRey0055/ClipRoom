import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { AlertCircle, ChevronRight, Menu, Plus, X } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { LobbyHub } from './components/LobbyHub';
import { LobbySettingsModal } from './components/LobbySettingsModal';
import { PasteBoard } from './components/PasteBoard';
import { PasteNotepad } from './components/PasteNotepad';
import { Sidebar } from './components/Sidebar';
import { useAuth } from './context/AuthContext';
import { getFriendlyErrorMessage } from './lib/errorMessages';
import { db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  createPaste,
  leaveLobby,
  removeLobbyLink,
  syncLobbyLinkName,
} from './lib/lobbyService';
import { isValidLobbyId, normalizeLobbyId } from './lib/validation';
import type { Lobby, Paste, UserLobbyLink } from './types';

function readUrlLobbyParam(): string {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('lobby');
  if (!raw) return '';
  const normalized = normalizeLobbyId(raw);
  return isValidLobbyId(normalized) ? normalized : '';
}

export default function App() {
  const { user, displayName, isAuthReady, signOut } = useAuth();

  const [urlLobbyParam] = useState<string>(() => readUrlLobbyParam());
  const [urlAutoOpened, setUrlAutoOpened] = useState(false);

  const [lobbyLinks, setLobbyLinks] = useState<UserLobbyLink[]>([]);
  const [isLoadingLinks, setIsLoadingLinks] = useState(true);

  const [activeLobbyId, setActiveLobbyId] = useState<string | null>(null);
  const [activeLobby, setActiveLobby] = useState<Lobby | null>(null);
  const [isLoadingLobby, setIsLoadingLobby] = useState(false);
  const [deletedLobbyBanner, setDeletedLobbyBanner] = useState<string | null>(null);

  const [pastes, setPastes] = useState<Paste[]>([]);
  const [isLoadingPastes, setIsLoadingPastes] = useState(false);
  const [activePasteId, setActivePasteId] = useState<string | null>(null);
  const [pasteDeletedBanner, setPasteDeletedBanner] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const [isCreatingPaste, setIsCreatingPaste] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const ownerDeletingLobbyIdRef = useRef<string | null>(null);
  const autoRemovingLobbyIdRef = useRef<string | null>(null);
  const lobbyLinksRef = useRef<UserLobbyLink[]>([]);
  lobbyLinksRef.current = lobbyLinks;

  const activePasteExistsRef = useRef(false);

  if (fatalError) {
    throw fatalError;
  }

  const handleSelectHub = useCallback(() => {
    setActiveLobbyId(null);
    setActiveLobby(null);
    setActivePasteId(null);
    setPasteDeletedBanner(false);
    setWorkspaceError(null);
    setShowSettingsModal(false);
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const handleAutoRemoveDeletedLobby = useCallback(
    (staleLobbyId: string) => {
      if (!user) return;

      // If the owner just deleted their own lobby, let the normal owner flow handle exit
      if (ownerDeletingLobbyIdRef.current === staleLobbyId) {
        return;
      }

      // Guard against duplicate handling when both lobby and pastes snapshots fire together
      if (autoRemovingLobbyIdRef.current === staleLobbyId) {
        return;
      }
      autoRemovingLobbyIdRef.current = staleLobbyId;

      setIsLoadingLobby(false);
      setActiveLobby(null);
      setActiveLobbyId(null);
      setActivePasteId(null);
      setPastes([]);
      setShowSettingsModal(false);
      setPasteDeletedBanner(false);
      setWorkspaceError(null);
      window.history.replaceState(null, '', window.location.pathname);

      const hasSidebarEntry = lobbyLinksRef.current.some(
        (link) => link.lobbyId === staleLobbyId
      );
      if (hasSidebarEntry) {
        void removeLobbyLink({ lobbyId: staleLobbyId, user }).catch((err) => {
          console.error('[Cliproom:remove-deleted-lobby-link]', err);
        });
      }

      setDeletedLobbyBanner(
        "That lobby was deleted, so it's been removed from your sidebar."
      );
    },
    [user]
  );

  // Subscribe to user's sidebar lobby links once anonymous session and display name are ready
  useEffect(() => {
    if (!isAuthReady || !user || !displayName) {
      setLobbyLinks([]);
      setIsLoadingLinks(false);
      setActiveLobbyId(null);
      setActiveLobby(null);
      setActivePasteId(null);
      setPastes([]);
      setDeletedLobbyBanner(null);
      setWorkspaceError(null);
      return;
    }

    setIsLoadingLinks(true);
    const linksPath = `users/${user.uid}/lobbyLinks`;
    const q = query(
      collection(db, 'users', user.uid, 'lobbyLinks'),
      where('userId', '==', user.uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => d.data() as UserLobbyLink);
        rows.sort((a, b) => {
          const ta = a.joinedAt?.toMillis() ?? Date.now();
          const tb = b.joinedAt?.toMillis() ?? Date.now();
          return tb - ta;
        });
        setLobbyLinks(rows);
        setIsLoadingLinks(false);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, linksPath);
        } catch (err) {
          setFatalError(err as Error);
        }
      }
    );

    return () => unsubscribe();
  }, [isAuthReady, user, displayName]);

  // If URL includes ?lobby=ID and user is already a member, open it automatically once
  useEffect(() => {
    if (!user || isLoadingLinks || urlAutoOpened || !urlLobbyParam) return;
    setUrlAutoOpened(true);
    const alreadyJoined = lobbyLinks.some((l) => l.lobbyId === urlLobbyParam);
    if (alreadyJoined) {
      setActiveLobbyId(urlLobbyParam);
    }
  }, [user, isLoadingLinks, urlAutoOpened, urlLobbyParam, lobbyLinks]);

  // Subscribe to active lobby document
  useEffect(() => {
    if (!isAuthReady || !user || !activeLobbyId) {
      setActiveLobby(null);
      setIsLoadingLobby(false);
      return;
    }

    autoRemovingLobbyIdRef.current = null;
    setIsLoadingLobby(true);
    const lobbyPath = `lobbies/${activeLobbyId}`;

    const unsubscribe = onSnapshot(
      doc(db, 'lobbies', activeLobbyId),
      (snapshot) => {
        setIsLoadingLobby(false);
        if (!snapshot.exists()) {
          handleAutoRemoveDeletedLobby(activeLobbyId);
          return;
        }
        const data = snapshot.data() as Lobby;
        setActiveLobby(data);

        // Keep sidebar cached lobby name synchronized if owner renamed it
        const existingLink = lobbyLinksRef.current.find(
          (l) => l.lobbyId === data.lobbyId
        );
        if (existingLink && existingLink.lobbyName !== data.name) {
          void syncLobbyLinkName({
            userId: user.uid,
            lobbyId: data.lobbyId,
            lobbyName: data.name,
          }).catch((err) => {
            console.error('[Cliproom:sync-lobby-name]', err);
          });
        }
      },
      (error) => {
        const code = (error as { code?: string })?.code;
        if (code === 'permission-denied') {
          handleAutoRemoveDeletedLobby(activeLobbyId);
          return;
        }
        try {
          handleFirestoreError(error, OperationType.GET, lobbyPath);
        } catch (err) {
          setFatalError(err as Error);
        }
      }
    );

    return () => unsubscribe();
  }, [isAuthReady, user, activeLobbyId, handleAutoRemoveDeletedLobby]);

  // Subscribe to active lobby's pastes subcollection in real time
  useEffect(() => {
    if (!isAuthReady || !user || !activeLobbyId || !activeLobby) {
      setPastes([]);
      setIsLoadingPastes(false);
      return;
    }

    setIsLoadingPastes(true);
    const pastesPath = `lobbies/${activeLobbyId}/pastes`;
    const q = query(
      collection(db, 'lobbies', activeLobbyId, 'pastes'),
      where('lobbyId', '==', activeLobbyId)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows = snapshot.docs.map((d) => d.data() as Paste);
        rows.sort((a, b) => {
          const ta = a.updatedAt?.toMillis() ?? Date.now();
          const tb = b.updatedAt?.toMillis() ?? Date.now();
          return tb - ta;
        });
        setPastes(rows);
        setIsLoadingPastes(false);
      },
      (error) => {
        const code = (error as { code?: string })?.code;
        if (code === 'permission-denied') {
          // Parent lobby was deleted while subscribed; clean up sidebar entry cleanly
          setPastes([]);
          setIsLoadingPastes(false);
          handleAutoRemoveDeletedLobby(activeLobbyId);
          return;
        }
        try {
          handleFirestoreError(error, OperationType.LIST, pastesPath);
        } catch (err) {
          setFatalError(err as Error);
        }
      }
    );

    return () => unsubscribe();
  }, [isAuthReady, user, activeLobbyId, activeLobby, handleAutoRemoveDeletedLobby]);

  const activePaste = useMemo(
    () => (activePasteId ? pastes.find((p) => p.pasteId === activePasteId) ?? null : null),
    [activePasteId, pastes]
  );

  // Updated synchronously during render so PasteNotepad unmount cleanup knows
  // immediately when a paste or its parent lobby was deleted remotely.
  activePasteExistsRef.current = Boolean(activeLobby && activePaste);

  const handleRemotePasteDeleted = useCallback(() => {
    setActivePasteId(null);
    setPasteDeletedBanner(true);
  }, []);

  // Auto-dismiss the deleted-paste banner after a few seconds
  useEffect(() => {
    if (!pasteDeletedBanner) return;
    const t = window.setTimeout(() => setPasteDeletedBanner(false), 4500);
    return () => window.clearTimeout(t);
  }, [pasteDeletedBanner]);

  // If the currently open paste gets deleted remotely, return to the board cleanly
  useEffect(() => {
    if (activePasteId && !isLoadingPastes && activeLobby && !activePaste) {
      handleRemotePasteDeleted();
    }
  }, [activePasteId, isLoadingPastes, activeLobby, activePaste, handleRemotePasteDeleted]);

  const handleSelectLobby = (lobbyId: string) => {
    setActiveLobbyId(lobbyId);
    setActivePasteId(null);
    setPasteDeletedBanner(false);
    setDeletedLobbyBanner(null);
    setWorkspaceError(null);
    setShowSettingsModal(false);
    const nextUrl = `${window.location.pathname}?lobby=${encodeURIComponent(lobbyId)}`;
    window.history.replaceState(null, '', nextUrl);
  };

  const handleCreatePaste = async () => {
    if (!user || !activeLobbyId || isCreatingPaste) return;
    setIsCreatingPaste(true);
    setWorkspaceError(null);
    try {
      const pasteId = await createPaste({
        lobbyId: activeLobbyId,
        title: '',
        content: '',
        syntaxMode: 'code',
        user,
      });
      setActivePasteId(pasteId);
    } catch (err) {
      setWorkspaceError(getFriendlyErrorMessage(err, 'create-paste'));
    } finally {
      setIsCreatingPaste(false);
    }
  };

  const handleLeaveLobby = async () => {
    if (!user || !activeLobbyId) return;
    const leavingId = activeLobbyId;
    setWorkspaceError(null);
    try {
      await leaveLobby({ lobbyId: leavingId, user });
      handleSelectHub();
    } catch (err) {
      setWorkspaceError(getFriendlyErrorMessage(err, 'leave-lobby'));
    }
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading Cliproom...</div>
      </div>
    );
  }

  if (!user || !displayName) {
    return <AuthGate />;
  }

  const isOwner = Boolean(activeLobby && activeLobby.ownerId === user.uid);

  return (
    <div className="h-screen w-full flex overflow-hidden bg-[#F8FAFC]">
      <Sidebar
        displayName={displayName}
        lobbyLinks={lobbyLinks}
        activeLobbyId={activeLobbyId}
        isLoadingLinks={isLoadingLinks}
        isOpenMobile={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onSelectHub={handleSelectHub}
        onSelectLobby={handleSelectLobby}
        onSignOut={signOut}
      />

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Contextual Workspace Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open sidebar"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={handleSelectHub}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  activeLobbyId === null
                    ? 'font-semibold text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Lobbies
              </button>

              {activeLobby && (
                <>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setActivePasteId(null)}
                    className={`truncate max-w-[180px] sm:max-w-[260px] transition-colors ${
                      activePaste
                        ? 'text-slate-500 hover:text-slate-900'
                        : 'font-semibold text-slate-900'
                    }`}
                  >
                    {activeLobby.name}
                  </button>
                </>
              )}

              {activePaste && (
                <>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="font-semibold text-slate-900 truncate max-w-[160px] sm:max-w-[260px]">
                    {activePaste.title.trim() || 'Untitled Paste'}
                  </span>
                </>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeLobby && activePaste && (
              <button
                type="button"
                onClick={handleCreatePaste}
                disabled={isCreatingPaste}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                New Paste
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 overflow-y-auto">
          {deletedLobbyBanner && (
            <div className="max-w-5xl mx-auto px-6 pt-5">
              <div
                role="status"
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg"
              >
                <span>{deletedLobbyBanner}</span>
                <button
                  type="button"
                  onClick={() => setDeletedLobbyBanner(null)}
                  aria-label="Dismiss notice"
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-md shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {pasteDeletedBanner && (
            <div className="max-w-6xl mx-auto px-6 pt-5">
              <div
                role="status"
                className="px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
              >
                That paste was deleted by a collaborator.
              </div>
            </div>
          )}

          {workspaceError && (
            <div className="max-w-6xl mx-auto px-6 pt-5">
              <div
                role="alert"
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{workspaceError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setWorkspaceError(null)}
                  aria-label="Dismiss error"
                  className="p-1 text-red-600 hover:text-red-900 rounded-md shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {activeLobbyId === null ? (
            <LobbyHub
              user={user}
              lobbyLinks={lobbyLinks}
              initialJoinLobbyId={urlLobbyParam}
              onEnterLobby={handleSelectLobby}
            />
          ) : isLoadingLobby || !activeLobby ? (
            <div className="max-w-6xl mx-auto px-6 py-10 space-y-6 animate-pulse">
              <div className="h-8 w-56 bg-slate-200 rounded-lg" />
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                <div className="h-56 bg-white border border-slate-200 rounded-xl" />
                <div className="h-56 bg-white border border-slate-200 rounded-xl" />
                <div className="h-56 bg-white border border-slate-200 rounded-xl" />
              </div>
            </div>
          ) : activePaste ? (
            <PasteNotepad
              key={activePaste.pasteId}
              lobbyId={activeLobby.lobbyId}
              paste={activePaste}
              user={user}
              pasteExistsRef={activePasteExistsRef}
              onBack={() => setActivePasteId(null)}
              onRemoteDelete={handleRemotePasteDeleted}
            />
          ) : (
            <PasteBoard
              lobby={activeLobby}
              pastes={pastes}
              isLoadingPastes={isLoadingPastes}
              isOwner={isOwner}
              isCreatingPaste={isCreatingPaste}
              onCreatePaste={handleCreatePaste}
              onOpenPaste={(pasteId) => {
                setPasteDeletedBanner(false);
                setWorkspaceError(null);
                setActivePasteId(pasteId);
              }}
              onOpenSettings={() => setShowSettingsModal(true)}
              onLeaveLobby={handleLeaveLobby}
            />
          )}
        </main>
      </div>

      {showSettingsModal && activeLobby && isOwner && (
        <LobbySettingsModal
          lobby={activeLobby}
          user={user}
          onClose={() => setShowSettingsModal(false)}
          onBeforeDelete={(lobbyId) => {
            ownerDeletingLobbyIdRef.current = lobbyId;
          }}
          onDeleteFailed={() => {
            ownerDeletingLobbyIdRef.current = null;
          }}
          onDeleted={() => {
            setShowSettingsModal(false);
            handleSelectHub();
            ownerDeletingLobbyIdRef.current = null;
          }}
        />
      )}
    </div>
  );
}
