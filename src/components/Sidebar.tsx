import { FolderKey, Home, KeyRound, LogOut, X } from 'lucide-react';
import type { UserLobbyLink } from '../types';

interface SidebarProps {
  displayName: string;
  lobbyLinks: UserLobbyLink[];
  activeLobbyId: string | null;
  isLoadingLinks: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onSelectHub: () => void;
  onSelectLobby: (lobbyId: string) => void;
  onSignOut: () => void;
}

export function Sidebar({
  displayName,
  lobbyLinks,
  activeLobbyId,
  isLoadingLinks,
  isOpenMobile,
  onCloseMobile,
  onSelectHub,
  onSelectLobby,
  onSignOut,
}: SidebarProps) {
  const ownedLobbies = lobbyLinks.filter((l) => l.role === 'owner');
  const joinedLobbies = lobbyLinks.filter((l) => l.role === 'member');

  const handleNav = (fn: () => void) => {
    fn();
    onCloseMobile();
  };

  const content = (
    <div className="h-full flex flex-col bg-white border-r border-slate-200 w-[264px]">
      {/* Brand Header */}
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => handleNav(onSelectHub)}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap hover:text-blue-600 transition-colors"
        >
          Cliproom
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="lg:hidden p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation & Lobbies */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <button
            type="button"
            onClick={() => handleNav(onSelectHub)}
            className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeLobbyId === null
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Home className="w-4 h-4 shrink-0" />
            Create or Join Lobby
          </button>
        </div>

        {/* Owned Lobbies */}
        <div>
          <div className="px-3 mb-2 flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Created by You</span>
            <span className="font-mono tabular-nums">{ownedLobbies.length}</span>
          </div>

          {isLoadingLinks ? (
            <div className="space-y-2 px-3">
              <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
            </div>
          ) : ownedLobbies.length === 0 ? (
            <p className="px-3 text-xs text-slate-400 leading-relaxed">
              Lobbies you create will stay pinned here.
            </p>
          ) : (
            <ul className="space-y-1">
              {ownedLobbies.map((link) => {
                const isActive = activeLobbyId === link.lobbyId;
                return (
                  <li key={link.lobbyId}>
                    <button
                      type="button"
                      onClick={() => handleNav(() => onSelectLobby(link.lobbyId))}
                      className={`w-full text-left px-3 py-2 rounded-lg transition-colors flex items-start gap-2.5 ${
                        isActive
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <FolderKey
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          isActive ? 'text-blue-600' : 'text-slate-400'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate">{link.lobbyName}</div>
                        <div className="text-xs font-mono tabular-nums text-slate-500 truncate">
                          {link.lobbyId}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Joined Lobbies */}
        <div>
          <div className="px-3 mb-2 flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Joined Lobbies</span>
            <span className="font-mono tabular-nums">{joinedLobbies.length}</span>
          </div>

          {isLoadingLinks ? (
            <div className="space-y-2 px-3">
              <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
            </div>
          ) : joinedLobbies.length === 0 ? (
            <p className="px-3 text-xs text-slate-400 leading-relaxed">
              Enter a lobby code to join a shared room.
            </p>
          ) : (
            <ul className="space-y-1">
              {joinedLobbies.map((link) => {
                const isActive = activeLobbyId === link.lobbyId;
                return (
                  <li key={link.lobbyId}>
                    <button
                      type="button"
                      onClick={() => handleNav(() => onSelectLobby(link.lobbyId))}
                      className={`w-full text-left px-3 py-2 rounded-lg transition-colors flex items-start gap-2.5 ${
                        isActive
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <KeyRound
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          isActive ? 'text-blue-600' : 'text-slate-400'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate">{link.lobbyName}</div>
                        <div className="text-xs font-mono tabular-nums text-slate-500 truncate">
                          {link.lobbyId}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* User Account Footer */}
      <div className="p-4 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-900 truncate">{displayName}</div>
          <div className="text-xs text-slate-500 truncate">Anonymous session</div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          title="Sign out"
          aria-label="Sign out"
          className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block shrink-0 h-full">{content}</aside>

      {/* Mobile slide-over drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
