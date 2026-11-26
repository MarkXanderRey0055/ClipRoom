import React, { useState } from 'react';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { VALIDATION_LIMITS } from '../lib/validation';

export function AuthGate() {
  const { continueWithName, isSubmitting } = useAuth();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const res = await continueWithName(name);
    if (!res.ok) {
      setError(res.error ?? 'Unable to start session.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="w-full bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Cliproom
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Choose a display name
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Pick a short name to label your pastes across your devices, or leave it blank to join as Guest.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="display-name-input"
                  className="block text-sm font-medium text-slate-700"
                >
                  Display Name
                </label>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {name.length}/{VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                </span>
              </div>
              <input
                id="display-name-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value.slice(0, VALIDATION_LIMITS.DISPLAY_NAME_MAX));
                  setError(null);
                }}
                placeholder="Guest"
                maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                autoFocus
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <div className="space-y-1.5">
                  <div>{error}</div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {isSubmitting ? 'Entering Cliproom...' : 'Continue to Lobbies'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
