import React, { useState } from 'react';
import { Check, Copy, Link2, LogOut, Users, Wifi, WifiOff, X } from 'lucide-react';
import { NetRole, NetRoomSnapshot } from '../game/netTypes';
import { CupheadAvatar, MugmanAvatar } from './CharacterArt';
import { MultiplayerChat } from './MultiplayerChat';

interface MultiplayerModalProps {
  roomCode: string | null;
  role: NetRole | null;
  room: NetRoomSnapshot | null;
  busy: boolean;
  error: string | null;
  initialCode?: string;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  roomCode,
  role,
  room,
  busy,
  error,
  initialCode = '',
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onClose,
}) => {
  const [joinInput, setJoinInput] = useState(initialCode);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleCopyLink = async () => {
    if (!roomCode) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', roomCode);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleSubmitJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinInput.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (cleaned.length < 4) return;
    onJoinRoom(cleaned);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1525]/68 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ink-panel animate-pop-in flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-[#fffbeb]"
      >
        <div className="flex items-center justify-between border-b-[3px] border-[#0e1117] bg-white px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border-[2.5px] border-[#0e1117] bg-sky-400">
              <Users className="h-5 w-5 text-[#0e1117]" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-black text-[#0e1117]">
                Онлайн-мультиплеер
              </h2>
              <p className="text-[11px] font-semibold text-slate-500">
                Играйте вдвоём с разных устройств
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть мультиплеер"
            className="ink-btn flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#0e1117]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border-[2.5px] border-rose-700 bg-rose-100 px-3.5 py-2.5 text-xs font-bold text-rose-900">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!roomCode ? (
            <>
              <div className="rounded-2xl border-[2.5px] border-[#0e1117] bg-white p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#0e1117] bg-rose-500 p-0.5">
                    <CupheadAvatar className="h-full w-full" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-[#0e1117]">Создать комнату</div>
                    <div className="text-xs text-slate-500">
                      Ты — Капхед (красный), хост выбирает боссов
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onCreateRoom}
                  className="ink-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-rose-500 text-sm font-black text-white disabled:opacity-60"
                >
                  <Wifi className="h-4 w-4" />
                  <span>{busy ? 'Подключаюсь…' : 'Создать комнату'}</span>
                </button>
              </div>

              <form
                onSubmit={handleSubmitJoin}
                className="rounded-2xl border-[2.5px] border-[#0e1117] bg-white p-4 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#0e1117] bg-blue-600 p-0.5">
                    <MugmanAvatar className="h-full w-full" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-[#0e1117]">Войти по коду</div>
                    <div className="text-xs text-slate-500">
                      Ты — Магмэн (синий), введи 4-значный код друга
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinInput}
                    onChange={(e) =>
                      setJoinInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
                    }
                    placeholder="КОД"
                    maxLength={6}
                    className="w-full rounded-xl border-[2.5px] border-[#0e1117] bg-slate-50 px-3 py-2.5 text-center font-mono text-lg font-black tracking-[0.28em] text-[#0e1117] uppercase outline-none focus:bg-white focus:border-blue-600"
                  />
                  <button
                    type="submit"
                    disabled={busy || joinInput.trim().length < 4}
                    className="ink-btn min-h-[48px] shrink-0 rounded-xl bg-blue-600 px-5 text-sm font-black text-white disabled:opacity-50"
                  >
                    Войти
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="space-y-4">
              {/* Room code card */}
              <div className="rounded-2xl border-[3px] border-[#0e1117] bg-gradient-to-br from-amber-300 to-yellow-200 p-4 text-center shadow-[0_4px_0_#0e1117]">
                <div className="text-[11px] font-black uppercase tracking-wider text-amber-950">
                  Код комнаты
                </div>
                <div className="font-display my-1 text-4xl font-black tracking-[0.22em] text-[#0e1117]">
                  {roomCode}
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="ink-btn flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-extrabold text-[#0e1117]"
                  >
                    {copiedCode ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                    <span>{copiedCode ? 'Скопировано' : 'Копировать код'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="ink-btn flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#0e1117] px-3 text-xs font-extrabold text-white"
                  >
                    {copiedLink ? <Check className="h-4 w-4 text-emerald-400" /> : <Link2 className="h-4 w-4" />}
                    <span>{copiedLink ? 'Ссылка готова' : 'Ссылка другу'}</span>
                  </button>
                </div>
              </div>

              {/* Players status */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col items-center gap-1.5 rounded-2xl border-[2.5px] border-[#0e1117] bg-rose-50 p-3 text-center">
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#0e1117] bg-rose-500 p-0.5">
                    <CupheadAvatar className="h-full w-full" />
                    <span
                      className={`absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-[#0e1117] ${
                        room?.host.connected ? 'bg-emerald-400' : 'bg-slate-300'
                      }`}
                    />
                  </div>
                  <div className="text-xs font-black text-[#0e1117]">
                    Капхед {role === 'host' ? '(ты)' : ''}
                  </div>
                  <div className="text-[10px] font-bold text-rose-700">
                    {room?.host.connected ? 'В сети · Хост' : 'Отключён'}
                  </div>
                </div>

                <div className="flex flex-col items-center gap-1.5 rounded-2xl border-[2.5px] border-[#0e1117] bg-sky-50 p-3 text-center">
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#0e1117] bg-blue-600 p-0.5">
                    <div className={room?.guest?.connected ? '' : 'opacity-40 grayscale'}>
                      <MugmanAvatar className="h-full w-full" />
                    </div>
                    <span
                      className={`absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-[#0e1117] ${
                        room?.guest?.connected ? 'bg-emerald-400' : 'bg-amber-300'
                      }`}
                    />
                  </div>
                  <div className="text-xs font-black text-[#0e1117]">
                    Магмэн {role === 'guest' ? '(ты)' : ''}
                  </div>
                  <div className="text-[10px] font-bold text-blue-700">
                    {room?.guest?.connected ? 'В сети · Гость' : 'Ждём друга…'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white/90 px-3 py-2 text-center text-xs font-semibold text-slate-600 border border-slate-200">
                {role === 'host'
                  ? room?.guest?.connected
                    ? 'Выбери любого босса на карте — бой начнётся сразу у обоих!'
                    : 'Отправь код или ссылку другу. Пока ждёшь, можно гулять по острову.'
                  : 'Ты в комнате! Когда хост запустит бой, ты подключишься автоматически.'}
              </div>

              <MultiplayerChat variant="embedded" role={role} roomCode={roomCode} />

              <button
                type="button"
                onClick={onLeaveRoom}
                className="ink-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-200 text-xs font-extrabold text-[#0e1117]"
              >
                <LogOut className="h-4 w-4" />
                <span>Выйти из комнаты</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
