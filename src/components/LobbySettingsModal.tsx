import React, { useEffect, useState } from 'react';
import { AlertCircle, Trash2, X } from 'lucide-react';
import { getFriendlyErrorMessage } from '../lib/errorMessages';
import { deleteLobby, renameLobby } from '../lib/lobbyService';
import { VALIDATION_LIMITS } from '../lib/validation';
import type { Identity, Lobby } from '../types';

interface LobbySettingsModalProps {
  lobby: Lobby;
  user: Identity;
  onClose: () => void;
  onBeforeDelete?: (lobbyId: string) => void;
  onDeleteFailed?: () => void;
  onDeleted: () => void;
}

export function LobbySettingsModal({
  lobby,
  user,
  onClose,
  onBeforeDelete,
  onDeleteFailed,
  onDeleted,
}: LobbySettingsModalProps) {
  const [name, setName] = useState(lobby.name);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const [confirmStep, setConfirmStep] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);

    setIsSaving(true);
    try {
      await renameLobby({
        lobbyId: lobby.lobbyId,
        name: name.trim() || 'Untitled Lobby',
        user,
      });
      setSavedNotice(true);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'rename-lobby'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setError(null);
    onBeforeDelete?.(lobby.lobbyId);
    try {
      await deleteLobby({ lobbyId: lobby.lobbyId, user });
      onDeleted();
    } catch (err) {
      onDeleteFailed?.();
      setError(getFriendlyErrorMessage(err, 'delete-lobby'));
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lobby-settings-title"
        className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="lobby-settings-title" className="text-base font-semibold text-slate-900">
              Lobby Settings
            </h2>
            <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
              Code: {lobby.lobbyId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 -mr-2 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div>
            <label
              htmlFor="settings-lobby-name"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Lobby Name
            </label>
            <input
              id="settings-lobby-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSavedNotice(false);
              }}
              maxLength={VALIDATION_LIMITS.LOBBY_NAME_MAX}
              required
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {savedNotice && (
            <div className="text-xs font-medium text-emerald-700">
              Lobby name saved.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {isSaving ? 'Saving...' : 'Save Name'}
            </button>
          </div>
        </form>

        {/* Owner Permanent Deletion Zone */}
        <div className="px-6 py-5 bg-slate-50 border-t border-slate-200 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Delete Lobby</h3>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              Permanently deletes this lobby and all paste blocks inside it for every collaborator.
            </p>
          </div>

          {!confirmStep ? (
            <button
              type="button"
              onClick={() => setConfirmStep(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Lobby Permanently
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                {isDeleting ? 'Deleting Lobby...' : 'Confirm Permanent Delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmStep(false)}
                disabled={isDeleting}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
