import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Hash,
  RefreshCw,
  Trash2,
  WrapText,
} from 'lucide-react';
import {
  getFriendlyErrorMessage,
  isNotFoundError,
  isPermissionDeniedError,
  isQuotaError,
} from '../lib/errorMessages';
import { deletePaste, updatePaste } from '../lib/lobbyService';
import {
  countLines,
  countWords,
  formatBytes,
  formatRelativeTime,
  VALIDATION_LIMITS,
} from '../lib/validation';
import type { Identity, Paste, SyntaxMode } from '../types';

const RETRY_DELAYS_MS = [2000, 4000, 8000, 15000];

interface PasteNotepadProps {
  lobbyId: string;
  paste: Paste;
  user: Identity;
  pasteExistsRef: React.MutableRefObject<boolean>;
  onBack: () => void;
  onRemoteDelete: () => void;
}

export function PasteNotepad({
  lobbyId,
  paste,
  user,
  pasteExistsRef,
  onBack,
  onRemoteDelete,
}: PasteNotepadProps) {
  const [title, setTitle] = useState(paste.title);
  const [content, setContent] = useState(paste.content);
  const [syntaxMode, setSyntaxMode] = useState<SyntaxMode>(paste.syntaxMode);
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [wordWrap, setWordWrap] = useState(true);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty' | 'retrying'>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [autoRetryPaused, setAutoRetryPaused] = useState(false);
  const [pendingLeaveOnError, setPendingLeaveOnError] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [remoteConflict, setRemoteConflict] = useState<{
    editorName: string;
    title: string;
    content: string;
    syntaxMode: SyntaxMode;
  } | null>(null);

  const isDirtyRef = useRef(false);
  const isSavingRef = useRef(false);
  const pendingResaveRef = useRef(false);
  const isMountedRef = useRef(true);
  const wasDeletedLocallyRef = useRef(false);
  const retryAttemptRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const onRemoteDeleteRef = useRef(onRemoteDelete);
  onRemoteDeleteRef.current = onRemoteDelete;

  const latestDraftRef = useRef({
    title: paste.title,
    content: paste.content,
    syntaxMode: paste.syntaxMode,
  });
  const lastRemoteVersionRef = useRef<string>(
    `${paste.updatedAt?.toMillis() ?? 0}|${paste.title}|${paste.content}|${paste.syntaxMode}`
  );
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const clearTimers = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  // Sync incoming real-time Firestore updates safely
  useEffect(() => {
    const incomingKey = `${paste.updatedAt?.toMillis() ?? 0}|${paste.title}|${paste.content}|${paste.syntaxMode}`;
    if (incomingKey === lastRemoteVersionRef.current) return;
    lastRemoteVersionRef.current = incomingKey;

    const draft = latestDraftRef.current;
    const matchesLocalDraft =
      draft.title === paste.title &&
      draft.content === paste.content &&
      draft.syntaxMode === paste.syntaxMode;

    if (matchesLocalDraft) {
      clearTimers();
      isDirtyRef.current = false;
      retryAttemptRef.current = 0;
      setSaveState('saved');
      setSaveError(null);
      setAutoRetryPaused(false);
      setPendingLeaveOnError(false);
      setRemoteConflict(null);
      return;
    }

    if (!isDirtyRef.current) {
      setTitle(paste.title);
      setContent(paste.content);
      setSyntaxMode(paste.syntaxMode);
      latestDraftRef.current = {
        title: paste.title,
        content: paste.content,
        syntaxMode: paste.syntaxMode,
      };
      setRemoteConflict(null);
    } else if (paste.lastEditedById !== user.uid) {
      setRemoteConflict({
        editorName: paste.lastEditedByName,
        title: paste.title,
        content: paste.content,
        syntaxMode: paste.syntaxMode,
      });
    }
  }, [paste, user.uid, clearTimers]);

  const flushSaveRef = useRef<() => Promise<boolean>>(async () => true);

  const scheduleRetry = useCallback(() => {
    if (!isMountedRef.current || !isDirtyRef.current) return;
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
    }
    const delay =
      RETRY_DELAYS_MS[Math.min(retryAttemptRef.current, RETRY_DELAYS_MS.length - 1)];
    retryAttemptRef.current += 1;
    retryTimerRef.current = window.setTimeout(() => {
      retryTimerRef.current = null;
      void flushSaveRef.current();
    }, delay);
  }, []);

  const flushSave = useCallback(async (): Promise<boolean> => {
    clearTimers();

    if (wasDeletedLocallyRef.current || !pasteExistsRef.current) {
      isDirtyRef.current = false;
      return true;
    }
    if (!isDirtyRef.current) {
      return true;
    }
    if (isSavingRef.current) {
      pendingResaveRef.current = true;
      return false;
    }

    const draftSnapshot = { ...latestDraftRef.current };
    isSavingRef.current = true;
    if (isMountedRef.current) {
      setSaveState('saving');
    }

    try {
      await updatePaste({
        lobbyId,
        pasteId: paste.pasteId,
        title: draftSnapshot.title,
        content: draftSnapshot.content,
        syntaxMode: draftSnapshot.syntaxMode,
        user,
      });

      isSavingRef.current = false;
      retryAttemptRef.current = 0;

      const latest = latestDraftRef.current;
      const changedDuringSave =
        pendingResaveRef.current ||
        latest.title !== draftSnapshot.title ||
        latest.content !== draftSnapshot.content ||
        latest.syntaxMode !== draftSnapshot.syntaxMode;
      pendingResaveRef.current = false;

      if (changedDuringSave) {
        isDirtyRef.current = true;
        if (isMountedRef.current) {
          setSaveState('dirty');
          setSaveError(null);
          setAutoRetryPaused(false);
          debounceTimerRef.current = window.setTimeout(() => {
            void flushSaveRef.current();
          }, 250);
        }
        return false;
      }

      isDirtyRef.current = false;
      if (isMountedRef.current) {
        setSaveState('saved');
        setSaveError(null);
        setAutoRetryPaused(false);
        setPendingLeaveOnError(false);
      }
      return true;
    } catch (err) {
      isSavingRef.current = false;
      pendingResaveRef.current = false;

      if (isNotFoundError(err)) {
        // A collaborator deleted this paste right before our write landed
        isDirtyRef.current = false;
        clearTimers();
        onRemoteDeleteRef.current();
        return false;
      }

      // Keep local draft intact and surface a visible retry state instead of staying stuck on "Saving..."
      isDirtyRef.current = true;
      if (isMountedRef.current) {
        const nonTransient = isPermissionDeniedError(err) || isQuotaError(err);
        setSaveState('retrying');
        setSaveError(getFriendlyErrorMessage(err, 'save-paste'));
        setAutoRetryPaused(nonTransient);
        if (!nonTransient) {
          scheduleRetry();
        }
      }
      return false;
    }
  }, [clearTimers, lobbyId, paste.pasteId, pasteExistsRef, scheduleRetry, user]);

  flushSaveRef.current = flushSave;

  const scheduleSave = useCallback(
    (next: { title: string; content: string; syntaxMode: SyntaxMode }) => {
      latestDraftRef.current = next;
      isDirtyRef.current = true;
      setSaveState('dirty');
      setPendingLeaveOnError(false);

      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      if (isSavingRef.current) {
        pendingResaveRef.current = true;
        return;
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void flushSaveRef.current();
      }, 380);
    },
    []
  );

  // Warn before closing tab with unsaved edits, flush when page hides, retry on reconnect
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (
        (isDirtyRef.current || isSavingRef.current) &&
        !wasDeletedLocallyRef.current &&
        pasteExistsRef.current
      ) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'hidden' &&
        isDirtyRef.current &&
        !wasDeletedLocallyRef.current &&
        pasteExistsRef.current
      ) {
        void flushSaveRef.current();
      }
    };

    const handlePageHide = () => {
      if (
        isDirtyRef.current &&
        !wasDeletedLocallyRef.current &&
        pasteExistsRef.current
      ) {
        void flushSaveRef.current();
      }
    };

    const handleOnline = () => {
      if (
        isDirtyRef.current &&
        !wasDeletedLocallyRef.current &&
        pasteExistsRef.current
      ) {
        retryAttemptRef.current = 0;
        void flushSaveRef.current();
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('online', handleOnline);
    };
  }, [pasteExistsRef]);

  // Flush pending edits on unmount unless the paste was deleted locally or remotely
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearTimers();

      if (
        !isDirtyRef.current ||
        wasDeletedLocallyRef.current ||
        !pasteExistsRef.current
      ) {
        return;
      }

      const draft = { ...latestDraftRef.current };
      void updatePaste({
        lobbyId,
        pasteId: paste.pasteId,
        title: draft.title,
        content: draft.content,
        syntaxMode: draft.syntaxMode,
        user,
      }).catch((err) => {
        if (isNotFoundError(err)) {
          onRemoteDeleteRef.current();
        } else {
          console.error('[Cliproom:unmount-save]', err);
        }
      });
    };
  }, [clearTimers, lobbyId, paste.pasteId, pasteExistsRef, user]);

  const handleBack = async () => {
    if (!isDirtyRef.current || wasDeletedLocallyRef.current || !pasteExistsRef.current) {
      onBack();
      return;
    }
    const saved = await flushSave();
    if (saved) {
      onBack();
    } else if (isMountedRef.current) {
      setPendingLeaveOnError(true);
    }
  };

  const handleDiscardAndLeave = () => {
    clearTimers();
    isDirtyRef.current = false;
    onBack();
  };

  const handleManualRetry = () => {
    retryAttemptRef.current = 0;
    setAutoRetryPaused(false);
    void flushSave();
  };

  const handleTitleChange = (nextTitle: string) => {
    const trimmedMax = nextTitle.slice(0, VALIDATION_LIMITS.TITLE_MAX);
    setTitle(trimmedMax);
    scheduleSave({ title: trimmedMax, content, syntaxMode });
  };

  const handleContentChange = (nextContent: string) => {
    const clamped = nextContent.slice(0, VALIDATION_LIMITS.CONTENT_MAX);
    setContent(clamped);
    scheduleSave({ title, content: clamped, syntaxMode });
  };

  const handleModeChange = (nextMode: SyntaxMode) => {
    setSyntaxMode(nextMode);
    scheduleSave({ title, content, syntaxMode: nextMode });
  };

  const handleAcceptRemote = () => {
    if (!remoteConflict) return;
    clearTimers();
    isDirtyRef.current = false;
    retryAttemptRef.current = 0;
    setTitle(remoteConflict.title);
    setContent(remoteConflict.content);
    setSyntaxMode(remoteConflict.syntaxMode);
    latestDraftRef.current = {
      title: remoteConflict.title,
      content: remoteConflict.content,
      syntaxMode: remoteConflict.syntaxMode,
    };
    setRemoteConflict(null);
    setSaveError(null);
    setAutoRetryPaused(false);
    setPendingLeaveOnError(false);
    setSaveState('saved');
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      retryAttemptRef.current = 0;
      void flushSave();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const nextValue = `${content.substring(0, start)}  ${content.substring(end)}`;
      handleContentChange(nextValue);
      window.requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      const el = document.createElement('textarea');
      el.value = content;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setActionError(null);
    wasDeletedLocallyRef.current = true;
    isDirtyRef.current = false;
    clearTimers();
    try {
      await deletePaste({ lobbyId, pasteId: paste.pasteId });
      onBack();
    } catch (err) {
      if (isNotFoundError(err)) {
        onBack();
        return;
      }
      wasDeletedLocallyRef.current = false;
      setIsDeleting(false);
      setConfirmDelete(false);
      setActionError(getFriendlyErrorMessage(err, 'delete-paste'));
    }
  };

  const handleEditorScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const linesCount = useMemo(() => Math.max(1, countLines(content)), [content]);
  const wordsCount = useMemo(() => countWords(content), [content]);
  const sizeLabel = useMemo(() => formatBytes(content), [content]);
  const lineNumberText = useMemo(() => {
    const arr = new Array<number>(linesCount);
    for (let i = 0; i < linesCount; i++) arr[i] = i + 1;
    return arr.join('\n');
  }, [linesCount]);

  return (
    <div className="h-[calc(100vh-4rem)] max-w-6xl mx-auto px-6 py-5 flex flex-col gap-4">
      {/* Notepad Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            All Pastes
          </button>

          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="Untitled Paste"
            aria-label="Paste title"
            maxLength={VALIDATION_LIMITS.TITLE_MAX}
            className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-transparent hover:border-slate-200 focus:border-blue-600 focus:bg-white bg-transparent text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Typography Mode Toggle */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => handleModeChange('code')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                syntaxMode === 'code'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mono
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('plain')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                syntaxMode === 'plain'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Plain
            </button>
          </div>

          {syntaxMode === 'code' && (
            <button
              type="button"
              onClick={() => setShowLineNumbers((v) => !v)}
              title="Toggle line numbers"
              aria-pressed={showLineNumbers}
              className={`p-2 rounded-lg border transition-colors ${
                showLineNumbers
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Hash className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setWordWrap((v) => !v)}
            title="Toggle word wrap"
            aria-pressed={wordWrap}
            className={`p-2 rounded-lg border transition-colors ${
              wordWrap
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <WrapText className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
              copied
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Copy
              </>
            )}
          </button>

          {confirmDelete ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete paste"
              className="p-2 text-slate-500 hover:text-red-600 bg-white border border-slate-200 hover:border-red-200 hover:bg-red-50/50 rounded-lg transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Save Failure / Retry Notice */}
      {saveState === 'retrying' && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              <strong>{autoRetryPaused ? 'Not saved.' : 'Not saved, retrying.'}</strong>{' '}
              {saveError ?? "Couldn't save, check your connection."} Your draft is still here.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualRetry}
              className="px-3 py-1 font-semibold bg-red-600 text-white hover:bg-red-700 rounded-md whitespace-nowrap"
            >
              Retry now
            </button>
            {pendingLeaveOnError && (
              <button
                type="button"
                onClick={handleDiscardAndLeave}
                className="px-2.5 py-1 font-medium text-red-800 hover:text-red-950 whitespace-nowrap"
              >
                Leave without saving
              </button>
            )}
          </div>
        </div>
      )}

      {/* Action Error Notice (e.g. failed delete) */}
      {actionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-medium text-red-700 hover:text-red-900 whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Remote Update Notice (only if another collaborator edited while local draft is unsaved) */}
      {remoteConflict && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>{remoteConflict.editorName}</strong> updated this note while you were typing.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAcceptRemote}
              className="px-3 py-1 font-semibold bg-amber-600 text-white hover:bg-amber-700 rounded-md whitespace-nowrap"
            >
              Load latest
            </button>
            <button
              type="button"
              onClick={() => setRemoteConflict(null)}
              className="px-2.5 py-1 font-medium text-amber-800 hover:text-amber-950 whitespace-nowrap"
            >
              Keep my draft
            </button>
          </div>
        </div>
      )}

      {/* Full-Height Collaborative Notepad Surface */}
      <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-xl overflow-hidden flex">
        {syntaxMode === 'code' && showLineNumbers && (
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-12 sm:w-14 shrink-0 py-5 pr-3 pl-2 bg-slate-50/80 border-r border-slate-100 text-right font-mono tabular-nums text-[13.5px] leading-6 text-slate-400 select-none overflow-hidden whitespace-pre"
          >
            {lineNumberText}
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          onKeyDown={handleTextareaKeyDown}
          onScroll={handleEditorScroll}
          placeholder="Start typing or paste text here — changes sync live across the lobby..."
          spellCheck={syntaxMode === 'plain'}
          wrap={wordWrap ? 'soft' : 'off'}
          maxLength={VALIDATION_LIMITS.CONTENT_MAX}
          className={`flex-1 w-full h-full resize-none px-5 py-5 text-slate-900 placeholder:text-slate-400 focus:outline-none leading-6 ${
            syntaxMode === 'code'
              ? 'font-mono text-[13.5px]'
              : 'font-sans text-[15px] leading-7'
          } ${wordWrap ? 'whitespace-pre-wrap' : 'whitespace-pre overflow-x-auto'}`}
        />
      </div>

      {/* Quiet Unboxed Metadata & Live Sync Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
          <span>
            {countLines(content)} {countLines(content) === 1 ? 'line' : 'lines'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {wordsCount} {wordsCount === 1 ? 'word' : 'words'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{sizeLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-sans">Created by {paste.authorName}</span>
        </div>

        <div className="flex items-center gap-1.5 whitespace-nowrap">
          {saveState === 'retrying' ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
              <span className="text-red-700 font-medium">
                {autoRetryPaused ? 'Not saved' : 'Not saved, retrying...'}
              </span>
              <button
                type="button"
                onClick={handleManualRetry}
                className="ml-1 text-red-700 underline hover:text-red-900 font-medium"
              >
                Retry
              </button>
            </>
          ) : saveState === 'saving' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />
              <span className="text-slate-700">Saving...</span>
            </>
          ) : saveState === 'dirty' ? (
            <span className="text-amber-700">Unsaved changes</span>
          ) : (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                Synced · Last edited by {paste.lastEditedByName}{' '}
                {formatRelativeTime(paste.updatedAt)}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
