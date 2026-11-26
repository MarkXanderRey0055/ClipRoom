import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Identity } from '../types';
import { sanitizeDisplayName } from '../lib/validation';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  providerNotEnabled?: boolean;
}

interface AuthContextValue {
  user: Identity | null;
  displayName: string | null;
  isAuthReady: boolean;
  isSubmitting: boolean;
  continueWithName: (rawName: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STORAGE_KEY_UID = 'cliproom_device_uid';

function getOrCreateDeviceUid(): string {
  try {
    let uid = localStorage.getItem(STORAGE_KEY_UID);
    if (!uid) {
      uid = 'dev_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      localStorage.setItem(STORAGE_KEY_UID, uid);
    }
    return uid;
  } catch {
    return 'dev_' + Math.random().toString(36).substring(2, 10);
  }
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Identity | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    // Name is session-only — always show the name screen on refresh.
    // Only the device UID is persisted so lobby history is preserved.
    getOrCreateDeviceUid(); // ensure UID exists in localStorage
    setIsAuthReady(true);
  }, []);

  const continueWithName = async (rawName: string): Promise<AuthActionResult> => {
    const cleanName = sanitizeDisplayName(rawName);
    setIsSubmitting(true);
    try {
      const uid = getOrCreateDeviceUid();
      const identity: Identity = { uid, displayName: cleanName };
      setUser(identity);
      setDisplayName(cleanName);
      return { ok: true };
    } finally {
      setIsSubmitting(false);
    }
  };

  const signOut = async () => {
    setUser(null);
    setDisplayName(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        displayName,
        isAuthReady,
        isSubmitting,
        continueWithName,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
