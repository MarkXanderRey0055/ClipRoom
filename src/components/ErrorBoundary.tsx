import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import {
  getFriendlyErrorMessage,
  isQuotaError,
  isReadUnitQuotaError,
  parseFirestoreErrorInfo,
} from '../lib/errorMessages';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  friendlyMessage: string;
  isQuota: boolean;
  isReadUnitQuota: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      friendlyMessage: '',
      isQuota: false,
      isReadUnitQuota: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      friendlyMessage: getFriendlyErrorMessage(error, 'load'),
      isQuota: isQuotaError(error),
      isReadUnitQuota: isReadUnitQuotaError(error),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    const parsed = parseFirestoreErrorInfo(error);
    console.error('[Cliproom:ErrorBoundary]', parsed ?? error, info.componentStack);
  }

  handleReload = () => {
    this.setState({
      hasError: false,
      friendlyMessage: '',
      isQuota: false,
      isReadUnitQuota: false,
    });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-slate-900">
                {this.state.isQuota ? 'Usage limit reached' : 'Something went wrong'}
              </h1>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                {this.state.friendlyMessage}
              </p>
              {this.state.isReadUnitQuota && (
                <a
                  href={upgradeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block mt-2 text-sm font-medium text-blue-600 hover:text-blue-700 underline"
                >
                  Open database usage console
                </a>
              )}
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Cliproom
            </button>
          </div>
        </div>
      </div>
    );
  }
}
