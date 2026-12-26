import React from 'react';
import { Award } from 'lucide-react';

interface ToastBannerProps {
  title: string;
  subtitle: string;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ title, subtitle }) => {
  return (
    <div className="animate-toast pointer-events-none fixed left-1/2 top-4 z-50 flex w-[min(92vw,380px)] items-center gap-3 rounded-2xl border-[3px] border-[#0e1117] bg-[#facc15] px-4 py-3 text-[#0e1117] shadow-[0_6px_0_#0e1117]">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-[2.5px] border-[#0e1117] bg-white">
        <Award className="h-5 w-5 text-amber-500" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-extrabold uppercase tracking-wide text-[#0e1117]/75">
          Достижение открыто
        </div>
        <div className="truncate text-sm font-extrabold">{title}</div>
        <div className="truncate text-xs font-medium text-[#0e1117]/80">{subtitle}</div>
      </div>
    </div>
  );
};
