import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Link2,
  LogOut,
  Plus,
  Search,
  Settings,
  Share2,
} from 'lucide-react';
import type { Lobby, Paste, SyntaxMode } from '../types';
import { countLines, formatBytes, formatRelativeTime } from '../lib/validation';

interface PasteBoardProps {
  lobby: Lobby;
  pastes: Paste[];
  isLoadingPastes: boolean;
  isOwner: boolean;
  isCreatingPaste: boolean;
  onCreatePaste: () => void;
  onOpenPaste: (pasteId: string) => void;
  onOpenSettings: () => void;
  onLeaveLobby: () => void;
}

export function PasteBoard({
  lobby,
  pastes,
  isLoadingPastes,
  isOwner,
  isCreatingPaste,
  onCreatePaste,
  onOpenPaste,
  onOpenSettings,
  onLeaveLobby,
}: PasteBoardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | SyntaxMode>('all');
  const [copiedPasteId, setCopiedPasteId] = useState<string | null>(null);
  const [showSharePanel, setShowSharePanel] = useState(false);
  const [copiedShareKey, setCopiedShareKey] = useState<'code' | 'link' | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const filteredPastes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pastes.filter((paste) => {
      if (modeFilter !== 'all' && paste.syntaxMode !== modeFilter) return false;
      if (!q) return true;
      return (
        paste.title.toLowerCase().includes(q) ||
        paste.content.toLowerCase().includes(q) ||
        paste.authorName.toLowerCase().includes(q)
      );
    });
  }, [pastes, searchQuery, modeFilter]);

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
  };

  const handleCopyPaste = async (e: React.MouseEvent, paste: Paste) => {
    e.stopPropagation();
    await copyText(paste.content);
    setCopiedPasteId(paste.pasteId);
    window.setTimeout(() => {
      setCopiedPasteId((curr) => (curr === paste.pasteId ? null : curr));
    }, 1800);
  };

  const handleCopyShare = async (type: 'code' | 'link') => {
    const inviteUrl = `${window.location.origin}${window.location.pathname}?lobby=${encodeURIComponent(lobby.lobbyId)}`;
    await copyText(type === 'code' ? lobby.lobbyId : inviteUrl);
    setCopiedShareKey(type);
    window.setTimeout(() => {
      setCopiedShareKey((curr) => (curr === type ? null : curr));
    }, 1800);
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-7 space-y-6">
      {/* Lobby Header & Actions */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 truncate">
            {lobby.name}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => handleCopyShare('code')}
              title="Copy lobby code"
              className="inline-flex items-center gap-1.5 font-mono tabular-nums font-medium text-slate-700 hover:text-blue-600 transition-colors"
            >
              <span>Code: {lobby.lobbyId}</span>
              {copiedShareKey === 'code' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            <span aria-hidden="true">·</span>
            <span>Created by {lobby.ownerName}</span>
            <span aria-hidden="true">·</span>
            <span>{isOwner ? 'Owner access' : 'Collaborative access'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowSharePanel((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              showSharePanel
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Share2 className="w-4 h-4" />
            Share Lobby
          </button>

          {isOwner ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Settings className="w-4 h-4" />
              Settings
            </button>
          ) : confirmLeave ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={onLeaveLobby}
                className="px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
              >
                Confirm Leave
              </button>
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmLeave(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Leave
            </button>
          )}

          <button
            type="button"
            onClick={onCreatePaste}
            disabled={isCreatingPaste}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {isCreatingPaste ? 'Creating...' : 'New Paste'}
          </button>
        </div>
      </div>

      {/* Expandable Share Code Panel */}
      {showSharePanel && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500">Lobby Code</div>
            <div className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900">
              {lobby.lobbyId}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Anyone with this code can join and edit pastes in this lobby.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyShare('code')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {copiedShareKey === 'code' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Code Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Code
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleCopyShare('link')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              {copiedShareKey === 'link' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Link Copied
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  Copy Direct Link
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter pastes by title, content, or author..."
            className="w-full h-10 pl-10 pr-3.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['all', 'code', 'plain'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setModeFilter(mode)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  modeFilter === mode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'all' ? 'All' : mode === 'code' ? 'Mono' : 'Plain'}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
            {filteredPastes.length} {filteredPastes.length === 1 ? 'paste' : 'pastes'}
          </span>
        </div>
      </div>

      {/* Paste Block Cards Grid */}
      {isLoadingPastes ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-xl p-5 h-[228px] flex flex-col justify-between animate-pulse"
            >
              <div className="space-y-3">
                <div className="h-4 w-1/2 bg-slate-200 rounded" />
                <div className="h-28 w-full bg-slate-100 rounded-lg" />
              </div>
              <div className="h-3 w-2/3 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : pastes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-16 text-center">
          <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <FileText className="w-5 h-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            No paste blocks yet
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            Create your first paste card in this lobby. Anyone who joins with the lobby code can click any card to open and edit it live as a notepad.
          </p>
          <button
            type="button"
            onClick={onCreatePaste}
            disabled={isCreatingPaste}
            className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Create First Paste
          </button>
        </div>
      ) : filteredPastes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">No matching pastes</p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search or switching the filter back to All.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredPastes.map((paste) => {
            const lines = countLines(paste.content);
            const sizeLabel = formatBytes(paste.content);
            const isCopied = copiedPasteId === paste.pasteId;
            const previewText = paste.content.trim().length > 0 ? paste.content : '';

            return (
              <article
                key={paste.pasteId}
                role="button"
                tabIndex={0}
                onClick={() => onOpenPaste(paste.pasteId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenPaste(paste.pasteId);
                  }
                }}
                className="group bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-5 flex flex-col justify-between transition-colors text-left focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <div>
                  {/* Card Title & Quick Copy */}
                  <div className="flex items-start justify-between gap-3">
                    <h3
                      className={`text-sm font-semibold truncate ${
                        paste.title.trim() ? 'text-slate-900' : 'text-slate-400 italic font-normal'
                      }`}
                    >
                      {paste.title.trim() || 'Untitled Paste'}
                    </h3>

                    <button
                      type="button"
                      onClick={(e) => handleCopyPaste(e, paste)}
                      aria-label={`Copy ${paste.title || 'paste'}`}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        isCopied
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>

                  {/* Snippet Preview Surface */}
                  <div className="mt-3.5 rounded-lg bg-slate-50 p-3.5 h-[132px] overflow-hidden relative">
                    {previewText ? (
                      <pre
                        className={`${
                          paste.syntaxMode === 'code'
                            ? 'font-mono text-[12.5px]'
                            : 'font-sans text-[13px]'
                        } text-slate-700 leading-relaxed whitespace-pre-wrap break-words line-clamp-5`}
                      >
                        {previewText}
                      </pre>
                    ) : (
                      <p className="text-xs text-slate-400 italic">
                        Empty paste — click to open notepad and start typing.
                      </p>
                    )}
                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-slate-50 to-transparent"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Unboxed Metadata Footer */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5 truncate tabular-nums">
                    <span>
                      {lines} {lines === 1 ? 'line' : 'lines'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{sizeLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(paste.updatedAt)}</span>
                  </div>
                  <span className="text-blue-600 font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shrink-0">
                    Open notepad
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
