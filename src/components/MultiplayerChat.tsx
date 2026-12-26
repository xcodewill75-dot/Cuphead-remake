import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { arcadeAudio } from '../game/audio';
import { mpClient } from '../game/mpClient';
import { NetChatMessage, NetRole } from '../game/netTypes';

const QUICK_REPLIES = ['Го!', 'Погнали!', 'Жди меня', 'Парируй!', 'Красава!'];

interface MultiplayerChatProps {
  variant?: 'embedded' | 'floating';
  role: NetRole | null;
  roomCode: string | null;
  floatingClassName?: string;
}

export const MultiplayerChat: React.FC<MultiplayerChatProps> = ({
  variant = 'floating',
  role,
  roomCode,
  floatingClassName = 'bottom-4 right-4',
}) => {
  const [messages, setMessages] = useState<NetChatMessage[]>(() => [...mpClient.chatMessages]);
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    setMessages([...mpClient.chatMessages]);
    setUnread(0);
  }, [roomCode]);

  useEffect(() => {
    const unsub = mpClient.subscribe((msg) => {
      if (msg.type === 'room:created' || msg.type === 'room:joined' || msg.type === 'room:rejoined') {
        setMessages([...mpClient.chatMessages]);
      } else if (msg.type === 'chat:msg') {
        setMessages([...mpClient.chatMessages]);
        if (variant === 'floating' && !openRef.current && msg.message.role !== role) {
          setUnread((u) => u + 1);
          arcadeAudio.click();
        }
      }
    });
    return unsub;
  }, [variant, role]);

  useEffect(() => {
    if (variant === 'embedded' || open) {
      const el = listRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [messages, open, variant]);

  useEffect(() => {
    if (open) {
      setUnread(0);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  if (!roomCode) return null;

  const sendText = (raw: string) => {
    const text = raw.trim().slice(0, 180);
    if (!text) return;
    mpClient.sendChat(text);
    setDraft('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendText(draft);
  };

  const renderChatBody = (compact: boolean) => (
    <div className="flex flex-col gap-2">
      <div
        ref={listRef}
        className={`overflow-y-auto rounded-xl border-[2px] border-[#0e1117] bg-[#fffef5] p-2.5 space-y-1.5 ${
          compact ? 'h-44' : 'h-36'
        }`}
      >
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-[11px] font-semibold text-slate-400">
            Напиши напарнику сообщение…
          </div>
        ) : (
          messages.map((m) => {
            const isMine = m.role === role;
            const isHost = m.role === 'host';
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl border-[2px] border-[#0e1117] px-2.5 py-1 text-xs shadow-[0_2px_0_#0e1117] ${
                    isHost ? 'bg-rose-100 text-[#0e1117]' : 'bg-sky-100 text-[#0e1117]'
                  }`}
                >
                  <span
                    className={`mr-1.5 text-[10px] font-black uppercase ${
                      isHost ? 'text-rose-700' : 'text-blue-700'
                    }`}
                  >
                    {m.sender}:
                  </span>
                  <span className="font-semibold break-words">{m.text}</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick one-tap phrases */}
      <div className="flex flex-wrap gap-1">
        {QUICK_REPLIES.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => sendText(q)}
            className="rounded-lg border-[1.5px] border-[#0e1117] bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-[#0e1117] hover:bg-amber-200 active:translate-y-0.5"
          >
            {q}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-1.5">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          maxLength={180}
          placeholder="Сообщение…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape' && variant === 'floating') {
              inputRef.current?.blur();
              setOpen(false);
            }
          }}
          onKeyUp={(e) => e.stopPropagation()}
          className="min-w-0 flex-1 rounded-xl border-[2.5px] border-[#0e1117] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0e1117] outline-none focus:border-blue-600"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Отправить"
          className="ink-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-[#0e1117] disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );

  if (variant === 'embedded') {
    return (
      <div className="rounded-2xl border-[2.5px] border-[#0e1117] bg-white p-3 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-black text-[#0e1117]">
          <MessageSquare className="h-4 w-4 text-sky-600" />
          <span>Чат комнаты</span>
        </div>
        {renderChatBody(false)}
      </div>
    );
  }

  return (
    <div className={`pointer-events-auto fixed z-30 ${floatingClassName}`}>
      {open ? (
        <div className="ink-panel animate-pop-in w-72 sm:w-80 rounded-2xl bg-[#fffbeb] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-black text-[#0e1117]">
              <MessageSquare className="h-4 w-4 text-sky-600" />
              <span>Чат · {roomCode}</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Свернуть чат"
              className="ink-btn flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#0e1117]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {renderChatBody(true)}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Открыть чат"
          className="ink-btn relative flex h-11 items-center gap-1.5 rounded-xl bg-white/95 px-3 text-xs font-extrabold text-[#0e1117]"
        >
          <MessageSquare className="h-4 w-4 text-sky-600" />
          <span className="hidden sm:inline">Чат</span>
          {unread > 0 && (
            <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-[#0e1117] bg-rose-500 px-1 text-[10px] font-black text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      )}
    </div>
  );
};
