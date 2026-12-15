import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kendala tak terduga.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Ruang Cerita ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Ada kendala saat memuat halaman ini. Silakan muat ulang.';
      if (this.state.message.includes('Quota exceeded')) {
        friendly =
          'Batas pemakaian harian penyimpanan telah tercapai dan akan kembali normal besok.';
      } else if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'Akses data ditolak. Pastikan kamu sudah masuk dengan akun Google yang benar.';
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FAF1F2] dark:bg-[#3F3242] p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#FFF9FA] dark:bg-[#4B3C4F] border border-[#EAD2D6] dark:border-[#614F66] p-7 text-center space-y-4">
            <h1 className="font-display text-2xl font-semibold text-[#3F3242] dark:text-[#F9F2F4]">
              Ada kendala sebentar
            </h1>
            <p className="text-sm text-[#615165] dark:text-[#DDD0D9] leading-relaxed">
              {friendly}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#3F3242] hover:bg-[#524256] dark:bg-[#FDADB3] dark:hover:bg-[#FEC4C8] text-[#FAF1F2] dark:text-[#3F3242] text-sm font-semibold transition-colors"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
