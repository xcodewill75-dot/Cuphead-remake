import React, { useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Music,
  RefreshCw,
  Shield,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { ACHIEVEMENTS, CHARMS, WEAPONS } from '../game/catalog';
import {
  exportSaveCode,
  getAchievementProgress,
  importSaveCode,
} from '../game/storage';
import { CharmId, GameSettings, GraphicsQuality, SaveData, TouchMode, WeaponId } from '../game/types';

interface SettingsModalProps {
  save: SaveData;
  onChangeSettings: (next: GameSettings) => void;
  onImportSave: (data: SaveData) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  save,
  onChangeSettings,
  onImportSave,
  onResetSave,
  onClose,
}) => {
  const s = save.settings;
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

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
  onEquipWeapon: (id: WeaponId, slot: 'primary' | 'secondary') => void;
  onToggleCharm: (id: CharmId) => void;
  onClose: () => void;
}

export const EquipModal: React.FC<EquipModalProps> = ({
  save,
  onEquipWeapon,
  onToggleCharm,
  onClose,
}) => {
  const [tab, setTab] = useState<'weapons' | 'charms'>('weapons');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1525]/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ink-panel animate-pop-in flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-[#fffbeb]"
      >
        <div className="flex items-center justify-between border-b-[3px] border-[#0e1117] bg-white px-5 py-3.5">
          <div>
            <h2 className="font-display text-base sm:text-lg font-black text-[#0e1117]">
              Экипировка
            </h2>
            <p className="text-[11px] font-semibold text-slate-500">
              Выбери 2 оружия и 1 способность перед боем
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

        <div className="flex gap-2 px-4 pt-3">
          <button
            type="button"
            onClick={() => setTab('weapons')}
            className={`min-h-[42px] flex-1 rounded-xl border-[2.5px] border-[#0e1117] text-xs sm:text-sm font-extrabold transition-colors ${
              tab === 'weapons' ? 'bg-[#0e1117] text-white' : 'bg-white text-[#0e1117]'
            }`}
          >
            Оружие ({save.ownedWeapons.length}/{WEAPONS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('charms')}
            className={`min-h-[42px] flex-1 rounded-xl border-[2.5px] border-[#0e1117] text-xs sm:text-sm font-extrabold transition-colors ${
              tab === 'charms' ? 'bg-[#0e1117] text-white' : 'bg-white text-[#0e1117]'
            }`}
          >
            Способности ({save.ownedCharms.length}/{CHARMS.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {tab === 'weapons' ? (
            WEAPONS.filter((w) => save.ownedWeapons.includes(w.id)).map((w) => {
              const isPrimary = save.equippedPrimary === w.id;
              const isSecondary = save.equippedSecondary === w.id;
              return (
                <div
                  key={w.id}
                  className="ink-panel-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl bg-white p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-[2.5px] border-[#0e1117]"
                      style={{ backgroundColor: w.color }}
                    >
                      <Sparkles className="h-5 w-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#0e1117] truncate">
                        {w.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {w.shortTag} · Урон <span className="font-mono-num">{w.damage}</span>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEquipWeapon(w.id, 'primary')}
                      className={`ink-btn flex min-h-[40px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-extrabold whitespace-nowrap ${
                        isPrimary ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-[#0e1117]'
                      }`}
                    >
                      {isPrimary && <Check className="h-3.5 w-3.5" />}
                      <span>Слот 1</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEquipWeapon(w.id, 'secondary')}
                      className={`ink-btn flex min-h-[40px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-extrabold whitespace-nowrap ${
                        isSecondary ? 'bg-sky-500 text-white' : 'bg-slate-100 text-[#0e1117]'
                      }`}
                    >
                      {isSecondary && <Check className="h-3.5 w-3.5" />}
                      <span>Слот 2</span>
                    </button>
                  </div>
                </div>
              );
            })
          ) : save.ownedCharms.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white/75 p-6 text-center text-sm font-bold text-slate-500">
              Способностей пока нет. Загляни в Лавку Кролика!
            </div>
          ) : (
            CHARMS.filter((c) => save.ownedCharms.includes(c.id)).map((c) => {
              const equipped = save.equippedCharm === c.id;
              return (
                <div
                  key={c.id}
                  className="ink-panel-sm flex items-center justify-between gap-2.5 rounded-2xl bg-white p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-[2.5px] border-[#0e1117]"
                        style={{ backgroundColor: c.color }}
                      >
                        {c.id === 'astral_cookie' ? (
                          <Sparkles className="h-5 w-5 text-white" />
                        ) : (
                          <Shield className="h-5 w-5 text-white" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-[#0e1117] truncate">
                          {c.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {c.id === 'astral_cookie'
                            ? 'Персонаж · 4 HP · 2× прыжок · Пари на рывок'
                            : c.shortTag}
                        </div>
                      </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleCharm(c.id)}
                    className={`ink-btn flex min-h-[40px] items-center gap-1 rounded-xl px-3.5 text-xs font-extrabold whitespace-nowrap ${
                      equipped ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-[#0e1117]'
                    }`}
                  >
                    {equipped && <Check className="h-3.5 w-3.5" />}
                    <span>{equipped ? 'Надето' : 'Надеть'}</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
