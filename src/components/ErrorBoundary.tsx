import React from 'react';
import { RefreshCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Uygulama hatası yakalandı:', error);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleSafeReset = () => {
    try {
      const raw = window.localStorage.getItem('harf_tangrami_save_v1');
      if (raw) {
        window.localStorage.setItem('harf_tangrami_save_backup', raw);
      }
      window.localStorage.removeItem('harf_tangrami_save_v1');
    } catch {
      // Ignore
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 shadow-xl text-center flex flex-col gap-4">
            <h1 className="font-display text-xl font-bold">Beklenmeyen bir durum oluştu</h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Atölyeyi yeniden yüklemeyi deneyebilirsin. Sorun sürerse kayıt yedeğini alıp ayarları sıfırlayabilirsin.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="btn-terracotta h-12 rounded-2xl font-display font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCcw className="w-4 h-4" />
                <span>Yeniden Yükle</span>
              </button>
              <button
                type="button"
                onClick={this.handleSafeReset}
                className="h-11 rounded-xl border border-[var(--border-hairline)] text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Yedekle ve Ayarları Sıfırla
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
