import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Неизвестная ошибка приложения';
    return {hasError: true, message};
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[CupHead Remake] Runtime error:', error, info);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleResetAndReload = (): void => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && key.startsWith('cuphead_remake_')) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen w-full bg-[#0e1525] text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border-2 border-[#facc15]/60 bg-[#17213a] p-6 shadow-2xl text-center space-y-4">
          <h1 className="font-display text-2xl font-black text-[#facc15]">
            Что-то пошло не так
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed">
            Произошла ошибка при запуске игры. Попробуйте перезагрузить страницу или сбросить локальные сохранения.
          </p>
          {this.state.message ? (
            <details className="text-left rounded-lg bg-[#0e1525]/80 border border-white/10 p-3 text-xs text-slate-300">
              <summary className="cursor-pointer font-semibold text-slate-200">
                Подробности ошибки
              </summary>
              <p className="mt-2 break-words font-mono text-[11px] text-rose-300">
                {this.state.message}
              </p>
            </details>
          ) : null}
          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 rounded-xl bg-[#facc15] px-4 py-2.5 text-sm font-extrabold text-[#111827] hover:bg-[#fde047] transition cursor-pointer"
            >
              Перезагрузить
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="flex-1 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/20 transition cursor-pointer"
            >
              Сбросить сохранения
            </button>
          </div>
        </div>
      </div>
    );
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </React.StrictMode>,
  );
}
