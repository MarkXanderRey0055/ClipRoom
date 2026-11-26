import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { getFriendlyErrorMessage } from '../lib/errorMessages';
import { createLobby, joinLobby } from '../lib/lobbyService';
import {
  formatRelativeTime,
  generateLobbyId,
  normalizeLobbyId,
  VALIDATION_LIMITS,
} from '../lib/validation';
import type { Identity, UserLobbyLink } from '../types';

interface LobbyHubProps {
  user: Identity;
  lobbyLinks: UserLobbyLink[];
  initialJoinLobbyId: string;
  onEnterLobby: (lobbyId: string) => void;
}

export function LobbyHub({
  user,
  lobbyLinks,
  initialJoinLobbyId,
  onEnterLobby,
}: LobbyHubProps) {
  // Join form state
  const [joinId, setJoinId] = useState(initialJoinLobbyId);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);

  // Create form state
  const [createName, setCreateName] = useState('');
  const [generatedId, setGeneratedId] = useState(() => generateLobbyId());
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (initialJoinLobbyId) {
      setJoinId(initialJoinLobbyId);
    }
  }, [initialJoinLobbyId]);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setIsJoining(true);
    try {
      const result = await joinLobby({
        lobbyId: joinId,
        user,
      });
      if (result.ok) {
        onEnterLobby(result.lobbyId);
      } else {
        setJoinError(result.message);
      }
    } catch (err) {
      setJoinError(getFriendlyErrorMessage(err, 'join-lobby'));
    } finally {
      setIsJoining(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    setIsCreating(true);
    try {
      const lobbyId = await createLobby({
        lobbyId: generatedId,
        name: createName.trim() || 'Untitled Lobby',
        user,
      });
      setCreateName('');
      setGeneratedId(generateLobbyId());
      onEnterLobby(lobbyId);
    } catch (err) {
      setCreateError(getFriendlyErrorMessage(err, 'create-lobby'));
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-8 lg:py-10 space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Lobby Hub
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter a lobby code to join a shared room, or create a new lobby and share its code across your devices.
        </p>
      </div>

      {/* 2-Column Balanced Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Join a Lobby */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-blue-600 shrink-0" />
              <h2 className="text-lg font-semibold text-slate-900">Join a Lobby</h2>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              Enter a lobby code to open the room and collaborate on pastes in real time.
            </p>

            <form id="join-lobby-form" onSubmit={handleJoinSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="join-lobby-id"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Lobby Code
                </label>
                <input
                  id="join-lobby-id"
                  type="text"
                  value={joinId}
                  onChange={(e) => {
                    setJoinId(normalizeLobbyId(e.target.value));
                    setJoinError(null);
                  }}
                  placeholder="e.g. K7P-492M"
                  maxLength={VALIDATION_LIMITS.LOBBY_ID_MAX}
                  autoComplete="off"
                  required
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-sm font-mono uppercase tracking-wider text-slate-900 placeholder:text-slate-400 placeholder:normal-case placeholder:tracking-normal focus:border-blue-600 focus:outline-none"
                />
              </div>

              {joinError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{joinError}</span>
                </div>
              )}
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100">
            <button
              type="submit"
              form="join-lobby-form"
              disabled={isJoining}
              className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {isJoining ? 'Joining...' : 'Join Lobby'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* Create a Lobby */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <Plus className="w-5 h-5 text-slate-800 shrink-0" />
              <h2 className="text-lg font-semibold text-slate-900">Create a Lobby</h2>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              Generate a unique lobby code. Anyone with the code can collaborate; only you can rename or delete the lobby.
            </p>

            <form id="create-lobby-form" onSubmit={handleCreateSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="create-lobby-name"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Lobby Name
                </label>
                <input
                  id="create-lobby-name"
                  type="text"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="e.g. Device Clipboard or Team Snippets"
                  maxLength={VALIDATION_LIMITS.LOBBY_NAME_MAX}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="generated-lobby-id"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Lobby Code
                  </label>
                  <button
                    type="button"
                    onClick={() => setGeneratedId(generateLobbyId())}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Regenerate
                  </button>
                </div>
                <input
                  id="generated-lobby-id"
                  type="text"
                  value={generatedId}
                  onChange={(e) => setGeneratedId(normalizeLobbyId(e.target.value))}
                  maxLength={VALIDATION_LIMITS.LOBBY_ID_MAX}
                  required
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-200 bg-slate-50 text-sm font-mono tabular-nums tracking-wider text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>

              {createError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100">
            <button
              type="submit"
              form="create-lobby-form"
              disabled={isCreating}
              className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {isCreating ? 'Creating Lobby...' : 'Create Lobby'}
            </button>
          </div>
        </section>
      </div>

      {/* Existing Lobbies Quick Table */}
      {lobbyLinks.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Your Active Lobbies</h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {lobbyLinks.length} {lobbyLinks.length === 1 ? 'lobby' : 'lobbies'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500 bg-slate-50/60">
                  <th className="py-2.5 px-6">Lobby Name</th>
                  <th className="py-2.5 px-4">Lobby Code</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4">Added</th>
                  <th className="py-2.5 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {lobbyLinks.map((link) => (
                  <tr
                    key={link.lobbyId}
                    onClick={() => onEnterLobby(link.lobbyId)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-6 font-medium text-slate-900 max-w-[260px] truncate">
                      {link.lobbyName}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {link.lobbyId}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {link.role === 'owner' ? 'Owner' : 'Collaborator'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatRelativeTime(link.joinedAt)}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEnterLobby(link.lobbyId);
                        }}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
