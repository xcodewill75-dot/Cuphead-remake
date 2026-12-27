import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bot,
  Check,
  Copy,
  Download,
  Music,
  RefreshCw,
  Shield,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { arcadeAudio } from '../game/audio';
import { ACHIEVEMENTS, CHARMS, SUPER_ARTS, WEAPONS } from '../game/catalog';
import { gamepadReader } from '../game/gamepad';
import {
  exportSaveCode,
  getAchievementProgress,
  importSaveCode,
} from '../game/storage';
import {
  CharmId,
  GameSettings,
  GraphicsQuality,
  PlayerInventory,
  SaveData,
  SuperArtId,
  TouchMode,
  WeaponId,
} from '../game/types';
import { CupheadAvatar, MugmanAvatar } from './CharacterArt';

interface SettingsModalProps {
  save: SaveData;
  coopActive?: boolean;
  onDisconnectP2?: () => void;
  onChangeSettings: (next: GameSettings) => void;
  onImportSave: (data: SaveData) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  save,
  coopActive = false,
  onDisconnectP2,
  onChangeSettings,
  onImportSave,
  onResetSave,
  onClose,
}) => {
  const s = save.settings;
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const [zipStatus, setZipStatus] = useState<string | null>(null);
  const [zipBlobUrl, setZipBlobUrl] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    return () => {
      if (zipBlobUrl) URL.revokeObjectURL(zipBlobUrl);
    };
  }, [zipBlobUrl]);

  const handleDownloadZip = async () => {
    if (zipBusy) return;
    setZipBusy(true);
    setZipStatus('Готовим архив игры…');
    try {
      const res = await fetch('/api/download-zip');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const blob = await res.blob();
      const file = new File([blob], 'cuphead-game.zip', { type: 'application/zip' });

      if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'CupHead Remake ZIP' });
          setZipStatus('Архив передан! Выбери «Сохранить в Файлы».');
          return;
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') {
            setZipStatus(null);
            return;
          }
          // Fall through to Blob link download
        }
      }

      const url = URL.createObjectURL(blob);
      setZipBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      const link = document.createElement('a');
      link.href = url;
      link.download = 'cuphead-game.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setZipStatus('Архив готов! Если загрузка не началась, нажми на ссылку ниже.');
    } catch {
      setZipStatus('Не удалось скачать через встроенный загрузчик. Попробуй кнопку ниже.');
    } finally {
      setZipBusy(false);
    }
  };

  const patch = (partial: Partial<GameSettings>) => {
    onChangeSettings({ ...s, ...partial });
  };

  const handleCopyCode = async () => {
    try {
      const code = exportSaveCode(save);
      await navigator.clipboard.writeText(code);
      setFeedback('Код сохранения скопирован!');
    } catch {
      setFeedback('Скопируй код вручную из поля ниже.');
      setImportText(exportSaveCode(save));
    }
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const handleImport = () => {
    const parsed = importSaveCode(importText);
    if (!parsed) {
      setFeedback('Неверный код сохранения.');
      return;
    }
    onImportSave(parsed);
    setImportText('');
    setFeedback('Прогресс успешно загружен!');
    window.setTimeout(() => setFeedback(null), 2600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1525]/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ink-panel animate-pop-in flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white"
      >
        <div className="flex items-center justify-between border-b-[3px] border-[#0e1117] px-5 py-3.5">
          <h2 className="font-display text-lg font-black text-[#0e1117]">Настройки</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="ink-btn flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#0e1117]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* SFX */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[#0e1117]">
                <Volume2 className="h-5 w-5 text-sky-600" />
                <span>Звуковые эффекты</span>
              </div>
              <button
                type="button"
                onClick={() => patch({ sfxEnabled: !s.sfxEnabled })}
                className={`ink-btn min-h-[38px] rounded-xl px-3.5 text-xs font-extrabold ${
                  s.sfxEnabled ? 'bg-emerald-400 text-[#0e1117]' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {s.sfxEnabled ? 'Вкл' : 'Выкл'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.sfxVolume}
              disabled={!s.sfxEnabled}
              onChange={(e) => patch({ sfxVolume: parseFloat(e.target.value) })}
              className="arcade-slider"
            />
          </div>

          {/* Music */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-[#0e1117]">
                <Music className="h-5 w-5 text-pink-600" />
                <span>Музыка</span>
              </div>
              <button
                type="button"
                onClick={() => patch({ musicEnabled: !s.musicEnabled })}
                className={`ink-btn min-h-[38px] rounded-xl px-3.5 text-xs font-extrabold ${
                  s.musicEnabled ? 'bg-emerald-400 text-[#0e1117]' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {s.musicEnabled ? 'Вкл' : 'Выкл'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.musicVolume}
              disabled={!s.musicEnabled}
              onChange={(e) => patch({ musicVolume: parseFloat(e.target.value) })}
              className="arcade-slider"
            />
          </div>

          {/* Graphics Quality */}
          <div className="space-y-2">
            <div className="font-bold text-[#0e1117]">Качество графики</div>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['low', 'Низкая'],
                ['medium', 'Средняя'],
                ['high', 'Высокая'],
              ] as Array<[GraphicsQuality, string]>).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => patch({ graphics: val })}
                  className={`ink-btn min-h-[42px] rounded-xl text-xs font-extrabold ${
                    s.graphics === val ? 'bg-[#0e1117] text-white' : 'bg-slate-100 text-[#0e1117]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Joystick & Auto-Fire */}
          <div className="space-y-2">
            <div className="font-bold text-[#0e1117]">Джойстик на экране</div>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['auto', 'Авто'],
                ['on', 'Всегда вкл'],
                ['off', 'Выкл'],
              ] as Array<[TouchMode, string]>).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => patch({ touchMode: val })}
                  className={`ink-btn min-h-[42px] rounded-xl text-xs font-extrabold ${
                    s.touchMode === val ? 'bg-[#0e1117] text-white' : 'bg-slate-100 text-[#0e1117]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            <div>
              <div className="font-bold text-[#0e1117]">Авто-огонь</div>
              <div className="text-xs text-slate-500">Удобнее для игры на iPhone</div>
            </div>
            <button
              type="button"
              onClick={() => patch({ autoFire: !s.autoFire })}
              className={`ink-btn min-h-[40px] rounded-xl px-4 text-xs font-extrabold ${
                s.autoFire ? 'bg-emerald-400 text-[#0e1117]' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {s.autoFire ? 'Вкл' : 'Выкл'}
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            <div className="flex items-start gap-2.5 pr-3">
              <Bot className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <div className="font-bold text-[#0e1117]">AI-Компаньон (Магмэн)</div>
                <div className="text-xs text-slate-500">
                  Управляет напарником через WebSocket (отключается при локальном/онлайн коопе)
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => patch({ aiCompanionEnabled: !s.aiCompanionEnabled })}
              className={`ink-btn min-h-[40px] shrink-0 rounded-xl px-4 text-xs font-extrabold ${
                s.aiCompanionEnabled ? 'bg-emerald-400 text-[#0e1117]' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {s.aiCompanionEnabled ? 'Вкл' : 'Выкл'}
            </button>
          </div>

          {coopActive && onDisconnectP2 && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4">
              <div>
                <div className="font-bold text-[#0e1117]">Режим на двоих</div>
                <div className="text-xs text-slate-500">Магмэн сейчас в игре (геймпад)</div>
              </div>
              <button
                type="button"
                onClick={onDisconnectP2}
                className="ink-btn min-h-[40px] rounded-xl bg-sky-500 px-3.5 text-xs font-extrabold text-white"
              >
                Отключить И2
              </button>
            </div>
          )}

          {/* Local Save Transfer (Export / Import) */}
          <div className="space-y-2.5 border-t border-slate-200 pt-4">
            <div className="font-bold text-[#0e1117]">Перенос сохранения</div>
            <p className="text-xs text-slate-500">
              Прогресс сохраняется автоматически на этом устройстве. Можно скопировать код и перенести на другой телефон.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="ink-btn flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-400 px-3 text-xs font-extrabold text-[#0e1117]"
              >
                <Copy className="h-4 w-4" />
                <span>Скопировать код</span>
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={!importText.trim()}
                className="ink-btn flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-amber-300 px-4 text-xs font-extrabold text-[#0e1117]"
              >
                <Upload className="h-4 w-4" />
                <span>Загрузить</span>
              </button>
            </div>
            <input
              type="text"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Вставь код сохранения CH26-..."
              className="w-full rounded-xl border-[2.5px] border-[#0e1117] bg-slate-50 px-3 py-2 text-xs font-mono text-[#0e1117] outline-none focus:bg-white"
            />
            {feedback && (
              <div className="text-xs font-bold text-emerald-600">{feedback}</div>
            )}
          </div>

          {/* Download Project ZIP */}
          <div className="space-y-2 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-[#0e1117]">Исходники игры (ZIP)</div>
                <div className="text-xs text-slate-500">Скачать архив проекта на устройство</div>
              </div>
              <button
                type="button"
                disabled={zipBusy}
                onClick={handleDownloadZip}
                className="ink-btn flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-indigo-500 px-3.5 text-xs font-extrabold text-white disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                <span>{zipBusy ? 'Готовим…' : 'Скачать ZIP'}</span>
              </button>
            </div>
            {zipStatus && (
              <div className="text-xs font-bold text-indigo-700">{zipStatus}</div>
            )}
            {(zipBlobUrl || zipStatus) && (
              <a
                href={zipBlobUrl ?? '/api/download-zip'}
                download="cuphead-game.zip"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-xs font-extrabold text-sky-600 underline"
              >
                Открыть прямую ссылку на cuphead-game.zip
              </a>
            )}
          </div>

          {/* Reset Progress */}
          <div className="border-t border-slate-200 pt-4">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:underline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Сбросить весь прогресс</span>
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-rose-50 p-3">
                <span className="text-xs font-bold text-rose-700">Точно сбросить?</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-[#0e1117] border border-slate-300"
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetSave();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Сбросить
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface AchievementsModalProps {
  save: SaveData;
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({ save, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1525]/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ink-panel animate-pop-in flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white"
      >
        <div className="flex items-center justify-between border-b-[3px] border-[#0e1117] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-amber-500" />
            <h2 className="font-display text-lg font-black text-[#0e1117]">
              Достижения ({save.achievements.length}/{ACHIEVEMENTS.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть достижения"
            className="ink-btn flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#0e1117]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = save.achievements.includes(ach.id);
            const prog = getAchievementProgress(save, ach.id);
            const pct = Math.min(100, (prog.current / prog.target) * 100);

            return (
              <div
                key={ach.id}
                className={`ink-panel-sm rounded-2xl p-3.5 ${
                  unlocked ? 'bg-amber-50' : 'bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-[2.5px] border-[#0e1117] ${
                        unlocked ? 'bg-[#facc15] text-[#0e1117]' : 'bg-slate-200 text-slate-400'
                      }`}
                    >
                      {unlocked ? <Check className="h-5 w-5 stroke-[3]" /> : <Award className="h-5 w-5" />}
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-[#0e1117]">{ach.name}</div>
                      <div className="text-xs text-slate-600">{ach.description}</div>
                    </div>
                  </div>
                  <span className="font-mono-num shrink-0 text-xs font-extrabold text-amber-600">
                    +{ach.rewardCoins} мон.
                  </span>
                </div>

                {!unlocked && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full border-2 border-[#0e1117] bg-slate-100">
                      <div
                        className="h-full bg-emerald-400 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-[11px] font-bold text-slate-600">
                      {prog.current}/{prog.target}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface EquipModalProps {
  save: SaveData;
  coopActive?: boolean;
  onEquipWeapon: (id: WeaponId, slot: 'primary' | 'secondary') => void;
  onToggleCharm: (id: CharmId) => void;
  onSelectSuper?: (id: SuperArtId) => void;
  onEquipWeaponP2?: (id: WeaponId, slot: 'primary' | 'secondary') => void;
  onToggleCharmP2?: (id: CharmId) => void;
  onClose: () => void;
}

interface PlayerCardProps {
  who: 1 | 2;
  inv: PlayerInventory;
  tab: 'weapons' | 'charms';
  onTabChange: (t: 'weapons' | 'charms') => void;
  onEquipWeapon: (id: WeaponId, slot: 'primary' | 'secondary') => void;
  onToggleCharm: (id: CharmId) => void;
  gpFocused: boolean;
  focusIdx: number;
  slotFocus: 'primary' | 'secondary';
}

const PlayerInventoryCard: React.FC<PlayerCardProps> = ({
  who,
  inv,
  tab,
  onTabChange,
  onEquipWeapon,
  onToggleCharm,
  gpFocused,
  focusIdx,
  slotFocus,
}) => {
  const isP2 = who === 2;
  const ownedWeaponsList = WEAPONS.filter((w) => inv.ownedWeapons.includes(w.id));
  const ownedCharmsList = CHARMS.filter((c) => inv.ownedCharms.includes(c.id));

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border-[3px] border-[#0e1117] shadow-[0_5px_0_#0e1117] ${
        isP2 ? 'bg-sky-50' : 'bg-rose-50'
      }`}
    >
      {/* Character Header Badge */}
      <div
        className={`flex items-center gap-2.5 border-b-[3px] border-[#0e1117] px-3 py-2 text-white ${
          isP2
            ? 'bg-gradient-to-r from-blue-600 to-sky-500'
            : 'bg-gradient-to-r from-red-600 to-rose-500'
        }`}
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-[2.5px] border-[#0e1117] bg-white p-0.5 shadow-[0_2px_0_#0e1117]">
          {isP2 ? (
            <MugmanAvatar className="h-full w-full" />
          ) : (
            <CupheadAvatar className="h-full w-full" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display text-sm sm:text-base font-black leading-tight truncate">
            {isP2 ? 'Магмэн' : 'Капхед'}
          </div>
          <div className="text-[11px] font-bold text-white/90">
            {isP2 ? 'Игрок 2 · Геймпад' : 'Игрок 1 · Клавиатура'}
          </div>
        </div>
      </div>

      {/* Independent Tabs */}
      <div className="flex gap-1.5 px-2.5 pt-2.5">
        <button
          type="button"
          onClick={() => onTabChange('weapons')}
          className={`min-h-[36px] flex-1 rounded-xl border-2 border-[#0e1117] text-[11px] font-extrabold transition-colors ${
            tab === 'weapons'
              ? isP2
                ? 'bg-blue-700 text-white'
                : 'bg-red-700 text-white'
              : 'bg-white text-[#0e1117]'
          }`}
        >
          Оружие ({inv.ownedWeapons.length}/{WEAPONS.length})
        </button>
        <button
          type="button"
          onClick={() => onTabChange('charms')}
          className={`min-h-[36px] flex-1 rounded-xl border-2 border-[#0e1117] text-[11px] font-extrabold transition-colors ${
            tab === 'charms'
              ? isP2
                ? 'bg-blue-700 text-white'
                : 'bg-red-700 text-white'
              : 'bg-white text-[#0e1117]'
          }`}
        >
          Перки ({inv.ownedCharms.length}/{CHARMS.length})
        </button>
      </div>

      {/* Items List */}
      <div className="flex-1 space-y-2 overflow-y-auto p-2.5 max-h-[46dvh] sm:max-h-[54dvh]">
        {tab === 'weapons' ? (
          ownedWeaponsList.map((w, idx) => {
            const isPrimary = inv.equippedPrimary === w.id;
            const isSecondary = inv.equippedSecondary === w.id;
            const isRowFocused = gpFocused && focusIdx === idx;
            return (
              <div
                key={w.id}
                className={`ink-panel-sm flex flex-col gap-2 rounded-xl bg-white p-2.5 transition-shadow ${
                  isRowFocused ? 'ring-4 ring-amber-400' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#0e1117]"
                    style={{ backgroundColor: w.color }}
                  >
                    <Sparkles className="h-4 w-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-[#0e1117] truncate">
                      {w.name}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {w.shortTag} · Урон <span className="font-mono-num">{w.damage}</span>
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onEquipWeapon(w.id, 'primary')}
                    className={`ink-btn flex min-h-[34px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-extrabold whitespace-nowrap ${
                      isPrimary ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-[#0e1117]'
                    } ${isRowFocused && slotFocus === 'primary' ? 'ring-4 ring-amber-400' : ''}`}
                  >
                    {isPrimary && <Check className="h-3 w-3" />}
                    <span>Слот 1</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEquipWeapon(w.id, 'secondary')}
                    className={`ink-btn flex min-h-[34px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-extrabold whitespace-nowrap ${
                      isSecondary ? 'bg-sky-500 text-white' : 'bg-slate-100 text-[#0e1117]'
                    } ${isRowFocused && slotFocus === 'secondary' ? 'ring-4 ring-amber-400' : ''}`}
                  >
                    {isSecondary && <Check className="h-3 w-3" />}
                    <span>Слот 2</span>
                  </button>
                </div>
              </div>
            );
          })
        ) : ownedCharmsList.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white/75 p-5 text-center text-xs font-bold text-slate-500">
            Способностей пока нет. Загляни в Лавку Кролика!
          </div>
        ) : (
          ownedCharmsList.map((c, idx) => {
            const equipped = inv.equippedCharm === c.id;
            const isRowFocused = gpFocused && focusIdx === idx;
            return (
              <div
                key={c.id}
                className={`ink-panel-sm flex items-center justify-between gap-2 rounded-xl bg-white p-2.5 transition-shadow ${
                  isRowFocused ? 'ring-4 ring-amber-400' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[#0e1117]"
                    style={{ backgroundColor: c.color }}
                  >
                    {c.id === 'astral_cookie' ? (
                      <Sparkles className="h-4 w-4 text-white" />
                    ) : (
                      <Shield className="h-4 w-4 text-white" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-[#0e1117] truncate">
                      {c.name}
                    </div>
                    <div className="text-[10px] text-slate-500 leading-tight">
                      {c.id === 'astral_cookie'
                        ? '4 HP · 2× прыжок · Пари на рывок'
                        : c.shortTag}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleCharm(c.id)}
                  className={`ink-btn flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-extrabold whitespace-nowrap ${
                    equipped ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-[#0e1117]'
                  } ${isRowFocused ? 'ring-4 ring-amber-400' : ''}`}
                >
                  {equipped && <Check className="h-3 w-3" />}
                  <span>{equipped ? 'Надето' : 'Надеть'}</span>
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export const EquipModal: React.FC<EquipModalProps> = ({
  save,
  coopActive = false,
  onEquipWeapon,
  onToggleCharm,
  onSelectSuper,
  onEquipWeaponP2,
  onToggleCharmP2,
  onClose,
}) => {
  const [tab1, setTab1] = useState<'weapons' | 'charms'>('weapons');
  const [tab2, setTab2] = useState<'weapons' | 'charms'>('weapons');
  const [focusIdx, setFocusIdx] = useState(0);
  const [slotFocus, setSlotFocus] = useState<'primary' | 'secondary'>('primary');
  const [gpActive, setGpActive] = useState(false);

  const p1Inv: PlayerInventory = {
    ownedWeapons: save.ownedWeapons,
    equippedPrimary: save.equippedPrimary,
    equippedSecondary: save.equippedSecondary,
    ownedCharms: save.ownedCharms,
    equippedCharm: save.equippedCharm,
  };
  const p2Inv: PlayerInventory = save.p2 ?? {
    ownedWeapons: ['peashooter'],
    equippedPrimary: 'peashooter',
    equippedSecondary: null,
    ownedCharms: [],
    equippedCharm: null,
  };

  // In single player, gamepad navigates P1's card. In co-op, gamepad navigates Mugman (P2)'s card!
  const gpTab = coopActive ? tab2 : tab1;
  const gpInv = coopActive ? p2Inv : p1Inv;
  const gpOwnedWeapons = WEAPONS.filter((w) => gpInv.ownedWeapons.includes(w.id));
  const gpOwnedCharms = CHARMS.filter((c) => gpInv.ownedCharms.includes(c.id));

  const stateRef = useRef({
    coopActive,
    gpTab,
    focusIdx,
    slotFocus,
    gpOwnedWeapons,
    gpOwnedCharms,
    onEquipWeapon,
    onToggleCharm,
    onEquipWeaponP2,
    onToggleCharmP2,
  });
  stateRef.current = {
    coopActive,
    gpTab,
    focusIdx,
    slotFocus,
    gpOwnedWeapons,
    gpOwnedCharms,
    onEquipWeapon,
    onToggleCharm,
    onEquipWeaponP2,
    onToggleCharmP2,
  };

  useEffect(() => {
    setFocusIdx(0);
  }, [gpTab]);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const gp = gamepadReader.poll();
      if (gp.connected) {
        const s = stateRef.current;
        const len = s.gpTab === 'weapons' ? s.gpOwnedWeapons.length : s.gpOwnedCharms.length;
        const toggleTab = () => {
          if (s.coopActive) setTab2((prev) => (prev === 'weapons' ? 'charms' : 'weapons'));
          else setTab1((prev) => (prev === 'weapons' ? 'charms' : 'weapons'));
        };
        if (gp.swapPressed) {
          setGpActive(true);
          arcadeAudio.click();
          toggleTab();
        } else if (gp.upPressed && len > 0) {
          setGpActive(true);
          arcadeAudio.click();
          setFocusIdx((prev) => (prev - 1 + len) % len);
        } else if (gp.downPressed && len > 0) {
          setGpActive(true);
          arcadeAudio.click();
          setFocusIdx((prev) => (prev + 1) % len);
        } else if (gp.leftPressed || gp.rightPressed) {
          setGpActive(true);
          arcadeAudio.click();
          if (s.gpTab === 'weapons') {
            setSlotFocus((prev) => (prev === 'primary' ? 'secondary' : 'primary'));
          } else {
            if (s.coopActive) setTab2('weapons');
            else setTab1('weapons');
          }
        } else if (gp.confirmPressed && len > 0) {
          setGpActive(true);
          const idx = Math.min(s.focusIdx, len - 1);
          if (s.gpTab === 'weapons') {
            const w = s.gpOwnedWeapons[idx];
            if (w) {
              if (s.coopActive && s.onEquipWeaponP2) s.onEquipWeaponP2(w.id, s.slotFocus);
              else s.onEquipWeapon(w.id, s.slotFocus);
            }
          } else {
            const c = s.gpOwnedCharms[idx];
            if (c) {
              if (s.coopActive && s.onToggleCharmP2) s.onToggleCharmP2(c.id);
              else s.onToggleCharm(c.id);
            }
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1525]/65 p-3 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ink-panel animate-pop-in flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-[#fffbeb]"
      >
        <div className="flex items-center justify-between border-b-[3px] border-[#0e1117] bg-white px-4 sm:px-5 py-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-black text-[#0e1117]">
              Экипировка
            </h2>
            <p className="text-[11px] font-semibold text-slate-500">
              {coopActive
                ? 'У каждого свой инвентарь: слева Капхед, справа Магмэн'
                : 'Выбери 2 оружия и 1 способность · Второй игрок: клавиатура + геймпад'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть экипировку"
            className="ink-btn flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#0e1117]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 sm:grid-cols-2 sm:p-4">
          {/* LEFT CARD: Cuphead (Red) */}
          <PlayerInventoryCard
            who={1}
            inv={p1Inv}
            tab={tab1}
            onTabChange={setTab1}
            onEquipWeapon={onEquipWeapon}
            onToggleCharm={onToggleCharm}
            gpFocused={!coopActive && gpActive}
            focusIdx={focusIdx}
            slotFocus={slotFocus}
          />

          {/* RIGHT CARD: Mugman (Blue) when joined, OR turned face-down labeled «Ушёл» */}
          {coopActive && onEquipWeaponP2 && onToggleCharmP2 ? (
            <PlayerInventoryCard
              who={2}
              inv={p2Inv}
              tab={tab2}
              onTabChange={setTab2}
              onEquipWeapon={onEquipWeaponP2}
              onToggleCharm={onToggleCharmP2}
              gpFocused={coopActive && gpActive}
              focusIdx={focusIdx}
              slotFocus={slotFocus}
            />
          ) : (
            <div className="relative flex min-h-[240px] flex-col items-center justify-center overflow-hidden rounded-2xl border-[3px] border-[#0e1117] bg-[#7f1d1d] p-5 text-center shadow-[0_5px_0_#0e1117]">
              {/* Card-back diamond pattern */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-xl border-[3px] border-amber-300/80 opacity-90"
                style={{
                  backgroundColor: '#991b1b',
                  backgroundImage:
                    'repeating-linear-gradient(45deg, rgba(251,191,36,0.28) 0 10px, transparent 10px 22px), repeating-linear-gradient(-45deg, rgba(251,191,36,0.28) 0 10px, transparent 10px 22px)',
                }}
              />
              {/* Turned-back badge */}
              <div className="relative z-10 flex flex-col items-center gap-2 rounded-2xl border-[3.5px] border-[#0e1117] bg-[#fef3c7] px-6 py-4 shadow-[0_5px_0_#0e1117]">
                <div className="opacity-45 grayscale">
                  <MugmanAvatar className="h-14 w-14" />
                </div>
                <div className="font-display text-3xl font-black tracking-wide text-[#0e1117] uppercase">
                  Ушёл
                </div>
                <div className="max-w-[190px] text-[11px] font-bold leading-snug text-amber-900">
                  Нажми клавиатуру и геймпад одновременно, чтобы позвать Магмэна
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Super Arts unlocked from Mausoleums I-III */}
        {onSelectSuper && (
          <div className="border-t-[3px] border-[#0e1117] bg-white px-4 py-3">
            <div className="mb-2 flex items-center justify-between text-xs font-extrabold text-[#0e1117]">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-cyan-600" />
                Супер-приём (Ульта на 5 карт EX)
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                Открываются в Мавзолеях
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SUPER_ARTS.map((sa) => {
                const unlocked = Boolean(save.unlockedSupers?.includes(sa.id));
                const active = save.equippedSuper === sa.id;
                return (
                  <button
                    key={sa.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onSelectSuper(sa.id)}
                    className={`ink-btn flex flex-col items-start rounded-xl px-3 py-2 text-left text-xs ${
                      !unlocked
                        ? 'bg-slate-200 text-slate-500 opacity-70'
                        : active
                          ? 'bg-cyan-500 text-white'
                          : 'bg-slate-50 text-[#0e1117]'
                    }`}
                  >
                    <span className="font-black">
                      {unlocked ? sa.name : `🔒 ${sa.name}`}
                    </span>
                    <span
                      className={`text-[10px] font-semibold ${
                        active ? 'text-cyan-50' : 'text-slate-500'
                      }`}
                    >
                      {unlocked ? sa.shortTag : `Мавзолей ${sa.mausoleumNum}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
