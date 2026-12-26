import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Coins,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { arcadeAudio } from '../game/audio';
import { gamepadReader } from '../game/gamepad';
import { CHARMS, getCharm, getWeapon, WEAPONS } from '../game/catalog';
import { CharmDef, CharmId, SaveData, WeaponDef, WeaponId } from '../game/types';
import { CupheadAvatar, MugmanAvatar } from './CharacterArt';

interface ShopViewProps {
  save: SaveData;
  coopActive?: boolean;
  onBack: () => void;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyCharm: (id: CharmId) => void;
  onBuyWeaponP2?: (id: WeaponId) => void;
  onBuyCharmP2?: (id: CharmId) => void;
}

type SelectedSlot =
  | { kind: 'weapon'; index: number; id: WeaponId }
  | { kind: 'charm'; index: number; id: CharmId };

const WEAPON_SLOT_COUNT = 3;
const CHARM_SLOT_COUNT = 2;

function pickInitialWeaponSlots(owned: WeaponId[]): (WeaponId | null)[] {
  const unowned = WEAPONS.filter((w) => !owned.includes(w.id)).map((w) => w.id);
  return Array.from({ length: WEAPON_SLOT_COUNT }, (_, i) => unowned[i] ?? null);
}

function pickInitialCharmSlots(owned: CharmId[]): (CharmId | null)[] {
  const unowned = CHARMS.filter((c) => !owned.includes(c.id)).map((c) => c.id);
  return Array.from({ length: CHARM_SLOT_COUNT }, (_, i) => unowned[i] ?? null);
}

/** Crisp cel-shaded SVG potion flask for weapons */
const WeaponPotionSvg: React.FC<{ color: string; accent: string; selected: boolean }> = ({
  color,
  accent,
  selected,
}) => (
  <svg
    viewBox="0 0 72 90"
    className={`h-full w-full drop-shadow-[0_4px_0_rgba(14,17,23,0.45)] transition-transform duration-150 ${
      selected ? 'scale-110' : ''
    }`}
    aria-hidden="true"
  >
    {/* Glowing halo when selected */}
    {selected && <circle cx="36" cy="54" r="30" fill={color} opacity="0.32" />}
    {/* Cork stopper */}
    <rect
      x="28"
      y="4"
      width="16"
      height="13"
      rx="3"
      fill="#b45309"
      stroke="#0e1117"
      strokeWidth="3.5"
    />
    <line x1="32" y1="8" x2="32" y2="14" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
    {/* Bottle neck & rim */}
    <rect
      x="26"
      y="14"
      width="20"
      height="17"
      rx="2"
      fill="#e0f2fe"
      stroke="#0e1117"
      strokeWidth="3.5"
    />
    <rect
      x="22"
      y="13"
      width="28"
      height="6"
      rx="3"
      fill="#f8fafc"
      stroke="#0e1117"
      strokeWidth="3.5"
    />
    {/* Round flask glass body */}
    <path
      d="M26 31 C11 36, 8 52, 11 66 C14 78, 24 84, 36 84 C48 84, 58 78, 61 66 C64 52, 61 36, 46 31 Z"
      fill="#f0f9ff"
      stroke="#0e1117"
      strokeWidth="3.5"
      strokeLinejoin="round"
    />
    {/* Colored magic liquid inside */}
    <path
      d="M14 52 Q25 46, 36 53 T58 51 C60 62, 57 74, 48 79 C42 82, 30 82, 24 79 C15 74, 12 63, 14 52 Z"
      fill={color}
      stroke="#0e1117"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    {/* Liquid surface meniscus */}
    <ellipse cx="36" cy="52" rx="20" ry="4.5" fill={accent} opacity="0.65" />
    {/* Floating bubbles */}
    <circle cx="27" cy="67" r="4" fill="#ffffff" opacity="0.72" />
    <circle cx="43" cy="60" r="3" fill="#ffffff" opacity="0.68" />
    <circle cx="36" cy="73" r="2.2" fill="#ffffff" opacity="0.6" />
    {/* Glass highlight reflection */}
    <path
      d="M20 44 C17 50, 17 59, 19 66"
      fill="none"
      stroke="#ffffff"
      strokeWidth="4"
      strokeLinecap="round"
      opacity="0.88"
    />
    {/* Star emblem on front */}
    <path
      d="M36 55 L38.6 60.5 L44.5 61.3 L40.2 65.4 L41.2 71.2 L36 68.4 L30.8 71.2 L31.8 65.4 L27.5 61.3 L33.4 60.5 Z"
      fill="#ffffff"
      stroke="#0e1117"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
);

/** Ornate crystal elixir SVG for central abilities / charms (or golden Astral Cookie!) */
const CharmPotionSvg: React.FC<{
  color: string;
  accent: string;
  selected: boolean;
  isCookie?: boolean;
}> = ({ color, accent, selected, isCookie }) =>
  isCookie ? (
    <svg
      viewBox="0 0 72 86"
      className={`h-full w-full drop-shadow-[0_4px_0_rgba(14,17,23,0.45)] transition-transform duration-150 ${
        selected ? 'scale-110' : ''
      }`}
      aria-hidden="true"
    >
      <circle cx="36" cy="48" r={selected ? 33 : 29} fill="#fef08a" opacity={selected ? 0.55 : 0.3} />
      {/* Golden radiant star-cookie */}
      <circle cx="36" cy="48" r="24" fill="#fbbf24" stroke="#0e1117" strokeWidth="3.8" />
      <circle cx="36" cy="48" r="18" fill="#fef08a" opacity="0.65" />
      {/* Sky-blue icing chips matching her skirt & gold stars */}
      <circle cx="28" cy="40" r="3.6" fill="#38bdf8" stroke="#0e1117" strokeWidth="1.8" />
      <circle cx="44" cy="43" r="3.2" fill="#f97316" stroke="#0e1117" strokeWidth="1.8" />
      <circle cx="32" cy="56" r="3.4" fill="#ec4899" stroke="#0e1117" strokeWidth="1.8" />
      <circle cx="45" cy="56" r="2.8" fill="#38bdf8" stroke="#0e1117" strokeWidth="1.6" />
      {/* Top sparkle crown */}
      <path
        d="M36 6 L39 15 L48 18 L39 21 L36 30 L33 21 L24 18 L33 15 Z"
        fill="#fef08a"
        stroke="#0e1117"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg
      viewBox="0 0 72 86"
      className={`h-full w-full drop-shadow-[0_4px_0_rgba(14,17,23,0.45)] transition-transform duration-150 ${
        selected ? 'scale-110' : ''
      }`}
      aria-hidden="true"
    >
      {selected && <circle cx="36" cy="50" r="31" fill={color} opacity="0.34" />}
      {/* Gold gem stopper */}
      <polygon
        points="36,3 45,12 39,19 33,19 27,12"
        fill="#facc15"
        stroke="#0e1117"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Ornate collar */}
      <rect
        x="24"
        y="18"
        width="24"
        height="7"
        rx="3.5"
        fill="#fbbf24"
        stroke="#0e1117"
        strokeWidth="3.2"
      />
      {/* Diamond-cut potion vial */}
      <polygon
        points="27,25 45,25 60,46 48,79 24,79 12,46"
        fill="#fefce8"
        stroke="#0e1117"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Inner glowing ability potion */}
      <polygon
        points="17,48 55,48 45,75 27,75"
        fill={color}
        stroke="#0e1117"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Top glow band */}
      <polygon points="21,42 51,42 55,48 17,48" fill={accent} opacity="0.85" />
      {/* Facet highlight */}
      <path
        d="M25 32 L18 46 L26 69"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.8"
      />
      {/* Center shield spark */}
      <circle cx="36" cy="60" r="7.5" fill="#ffffff" stroke="#0e1117" strokeWidth="2.2" />
      <circle cx="36" cy="60" r="3" fill={color} />
    </svg>
  );

export const ShopView: React.FC<ShopViewProps> = ({
  save,
  coopActive = false,
  onBack,
  onBuyWeapon,
  onBuyCharm,
  onBuyWeaponP2,
  onBuyCharmP2,
}) => {
  const [buyer, setBuyer] = useState<1 | 2>(1);
  const activeBuyer: 1 | 2 = coopActive ? buyer : 1;
  const activeOwnedWeapons =
    activeBuyer === 2 ? (save.p2?.ownedWeapons ?? ['peashooter']) : save.ownedWeapons;
  const activeOwnedCharms =
    activeBuyer === 2 ? (save.p2?.ownedCharms ?? []) : save.ownedCharms;

  const [weaponSlots, setWeaponSlots] = useState<(WeaponId | null)[]>(() =>
    pickInitialWeaponSlots(save.ownedWeapons)
  );
  const [charmSlots, setCharmSlots] = useState<(CharmId | null)[]>(() =>
    pickInitialCharmSlots(save.ownedCharms)
  );
  const [selected, setSelected] = useState<SelectedSlot | null>(null);
  const [vanishingKey, setVanishingKey] = useState<string | null>(null);
  const [spawningKey, setSpawningKey] = useState<string | null>(null);
  const [sparkleKey, setSparkleKey] = useState<string | null>(null);
  const [rabbitHop, setRabbitHop] = useState(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    setWeaponSlots(pickInitialWeaponSlots(activeOwnedWeapons));
    setCharmSlots(pickInitialCharmSlots(activeOwnedCharms));
    setSelected(null);
    // Refresh shop counter only when switching active buyer or co-op mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBuyer]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const selectedWeapon: WeaponDef | null =
    selected?.kind === 'weapon' ? getWeapon(selected.id) : null;
  const selectedCharm: CharmDef | null =
    selected?.kind === 'charm' ? getCharm(selected.id) : null;

  // Compute eye look & rabbit paw reaching direction toward the selected potion
  const targetLook = useMemo(() => {
    if (!selected) return { eyeX: 0, eyeY: 0, pawSide: 'none' as const, pawX: 0, pawY: 0 };
    if (selected.kind === 'weapon') {
      if (selected.index === 0) return { eyeX: -3.5, eyeY: 2.5, pawSide: 'left' as const, pawX: -14, pawY: 6 };
      if (selected.index === 1) return { eyeX: 0, eyeY: 3.5, pawSide: 'right' as const, pawX: -6, pawY: 8 };
      return { eyeX: 3.5, eyeY: 2.5, pawSide: 'right' as const, pawX: 20, pawY: 6 };
    }
    if (selected.index === 0) return { eyeX: -2, eyeY: 2, pawSide: 'left' as const, pawX: 2, pawY: -2 };
    return { eyeX: 2, eyeY: 2, pawSide: 'right' as const, pawX: -2, pawY: -2 };
  }, [selected]);

  const handleSelectWeapon = (index: number, id: WeaponId) => {
    if (vanishingKey) return;
    arcadeAudio.click();
    setSelected((prev) =>
      prev?.kind === 'weapon' && prev.index === index && prev.id === id
        ? null
        : { kind: 'weapon', index, id }
    );
  };

  const handleSelectCharm = (index: number, id: CharmId) => {
    if (vanishingKey) return;
    arcadeAudio.click();
    setSelected((prev) =>
      prev?.kind === 'charm' && prev.index === index && prev.id === id
        ? null
        : { kind: 'charm', index, id }
    );
  };

  const handleBuySelected = () => {
    if (!selected || vanishingKey) return;
    const isP2 = activeBuyer === 2 && Boolean(onBuyWeaponP2 && onBuyCharmP2);

    if (selected.kind === 'weapon') {
      const def = getWeapon(selected.id);
      if (save.coins < def.price) return;
      const slotIdx = selected.index;
      const slotKey = `w-${slotIdx}`;

      if (isP2 && onBuyWeaponP2) onBuyWeaponP2(def.id);
      else onBuyWeapon(def.id);
      setVanishingKey(slotKey);
      setSparkleKey(slotKey);
      setSelected(null);
      setRabbitHop(true);
      timersRef.current.push(window.setTimeout(() => setRabbitHop(false), 450));

      timersRef.current.push(
        window.setTimeout(() => {
          setWeaponSlots((prevSlots) => {
            const next = [...prevSlots];
            const updatedOwned = new Set<WeaponId>([...activeOwnedWeapons, def.id]);
            const alreadyShown = new Set(
              next.filter((x, i): x is WeaponId => x !== null && i !== slotIdx)
            );
            const replacement =
              WEAPONS.find((w) => !updatedOwned.has(w.id) && !alreadyShown.has(w.id))?.id ?? null;
            next[slotIdx] = replacement;
            return next;
          });
          setVanishingKey(null);
          setSpawningKey(slotKey);
          timersRef.current.push(window.setTimeout(() => setSpawningKey(null), 600));
          timersRef.current.push(window.setTimeout(() => setSparkleKey(null), 500));
        }, 420)
      );
      return;
    }

    const def = getCharm(selected.id);
    if (!def || save.coins < def.price) return;
    const slotIdx = selected.index;
    const slotKey = `c-${slotIdx}`;

    if (isP2 && onBuyCharmP2) onBuyCharmP2(def.id);
    else onBuyCharm(def.id);
    setVanishingKey(slotKey);
    setSparkleKey(slotKey);
    setSelected(null);
    setRabbitHop(true);
    timersRef.current.push(window.setTimeout(() => setRabbitHop(false), 450));

    timersRef.current.push(
      window.setTimeout(() => {
        setCharmSlots((prevSlots) => {
          const next = [...prevSlots];
          const updatedOwned = new Set<CharmId>([...activeOwnedCharms, def.id]);
          const alreadyShown = new Set(
            next.filter((x, i): x is CharmId => x !== null && i !== slotIdx)
          );
          const replacement =
            CHARMS.find((c) => !updatedOwned.has(c.id) && !alreadyShown.has(c.id))?.id ?? null;
          next[slotIdx] = replacement;
          return next;
        });
        setVanishingKey(null);
        setSpawningKey(slotKey);
        timersRef.current.push(window.setTimeout(() => setSpawningKey(null), 600));
        timersRef.current.push(window.setTimeout(() => setSparkleKey(null), 500));
      }, 420)
    );
  };

  // Gamepad Left Stick / D-Pad potion selection inside the Rabbit's Shop
  const shopGpRef = useRef({
    coopActive,
    buyer,
    selected,
    weaponSlots,
    charmSlots,
    vanishingKey,
    handleBuySelected,
    onBack,
  });
  shopGpRef.current = {
    coopActive,
    buyer,
    selected,
    weaponSlots,
    charmSlots,
    vanishingKey,
    handleBuySelected,
    onBack,
  };

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const gp = gamepadReader.poll();
      if (gp.connected) {
        const s = shopGpRef.current;
        if (!s.vanishingKey) {
          const validCharms = s.charmSlots
            .map((id, index) => (id ? { kind: 'charm' as const, index, id } : null))
            .filter((x): x is { kind: 'charm'; index: number; id: CharmId } => x !== null);
          const validWeapons = s.weaponSlots
            .map((id, index) => (id ? { kind: 'weapon' as const, index, id } : null))
            .filter((x): x is { kind: 'weapon'; index: number; id: WeaponId } => x !== null);

          if (gp.backPressed) {
            arcadeAudio.click();
            if (s.selected) {
              setSelected(null);
            } else {
              s.onBack();
              return;
            }
          } else if (gp.swapPressed && s.coopActive) {
            arcadeAudio.click();
            setBuyer((prev) => (prev === 1 ? 2 : 1));
          } else if (gp.confirmPressed && s.selected) {
            s.handleBuySelected();
          } else if (gp.leftPressed || gp.rightPressed || gp.upPressed || gp.downPressed) {
            if (s.coopActive && s.buyer !== 2) {
              arcadeAudio.click();
              setBuyer(2);
            } else {
              const pickFirst = (): SelectedSlot | null =>
                validWeapons[0] ?? validCharms[0] ?? null;

              if (!s.selected) {
                const first = pickFirst();
                if (first) {
                  arcadeAudio.click();
                  setSelected(first);
                }
              } else if (gp.upPressed && s.selected.kind === 'weapon' && validCharms.length > 0) {
                arcadeAudio.click();
                const targetIdx = Math.min(s.selected.index, validCharms.length - 1);
                setSelected(validCharms[targetIdx]);
              } else if (gp.downPressed && s.selected.kind === 'charm' && validWeapons.length > 0) {
                arcadeAudio.click();
                const targetIdx = Math.min(s.selected.index, validWeapons.length - 1);
                setSelected(validWeapons[targetIdx]);
              } else if (gp.leftPressed || gp.rightPressed) {
                const row = s.selected.kind === 'weapon' ? validWeapons : validCharms;
                if (row.length > 0) {
                  const curPos = Math.max(
                    0,
                    row.findIndex((item) => item.index === s.selected!.index)
                  );
                  const nextPos = gp.rightPressed
                    ? (curPos + 1) % row.length
                    : (curPos - 1 + row.length) % row.length;
                  arcadeAudio.click();
                  setSelected(row[nextPos]);
                }
              }
            }
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const remainingWeapons = WEAPONS.filter((w) => !activeOwnedWeapons.includes(w.id)).length;
  const remainingCharms = CHARMS.filter((c) => !activeOwnedCharms.includes(c.id)).length;

  const activeItemName = selectedWeapon?.name ?? selectedCharm?.name ?? '';
  const activeItemTag = selectedWeapon
    ? `${selectedWeapon.shortTag} · Урон ${selectedWeapon.damage}`
    : selectedCharm
      ? `Способность · ${selectedCharm.shortTag}`
      : '';
  const activeItemDesc = selectedWeapon?.description ?? selectedCharm?.description ?? '';
  const activeItemPrice = selectedWeapon?.price ?? selectedCharm?.price ?? 0;
  const activeItemColor = selectedWeapon?.color ?? selectedCharm?.color ?? '#f59e0b';
  const canAffordSelected = save.coins >= activeItemPrice;

  const rabbitMessage = selected
    ? activeItemName
    : remainingWeapons === 0 && remainingCharms === 0
      ? activeBuyer === 2
        ? 'Магмэн скупил всю лавку!'
        : 'Ты скупил всю лавку!'
      : coopActive
        ? activeBuyer === 2
          ? 'Покупает Магмэн (синий)!'
          : 'Покупает Капхед (красный)!'
        : 'Нажми на зелье на прилавке!';

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#1e293b]">
      {/* Top Bar */}
      <header className="z-30 flex items-center justify-between gap-2 border-b-[3px] border-[#0e1117] bg-[#fffbeb] safe-px safe-pt pb-2.5">
        <button
          type="button"
          onClick={onBack}
          className="ink-btn flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-[#0e1117] whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>На карту</span>
        </button>

        {coopActive ? (
          <div className="flex items-center gap-1.5 rounded-xl border-[2.5px] border-[#0e1117] bg-white p-1 shadow-[0_3px_0_#0e1117]">
            <button
              type="button"
              onClick={() => {
                arcadeAudio.click();
                setBuyer(1);
              }}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                activeBuyer === 1 ? 'bg-red-600 text-white' : 'text-[#0e1117] hover:bg-rose-50'
              }`}
            >
              <CupheadAvatar className="h-5 w-5" />
              <span className="hidden sm:inline">Капхед</span>
            </button>
            <button
              type="button"
              onClick={() => {
                arcadeAudio.click();
                setBuyer(2);
              }}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                activeBuyer === 2 ? 'bg-blue-600 text-white' : 'text-[#0e1117] hover:bg-sky-50'
              }`}
            >
              <MugmanAvatar className="h-5 w-5" />
              <span className="hidden sm:inline">Магмэн</span>
            </button>
          </div>
        ) : (
          <h1 className="font-display text-sm sm:text-lg font-black text-[#0e1117] truncate">
            Лавка Кролика
          </h1>
        )}

        <div className="ink-panel-sm flex items-center gap-1.5 rounded-xl bg-amber-300 px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-extrabold text-[#0e1117] whitespace-nowrap">
          <Coins className="h-4 w-4" />
          <span className="font-mono-num">{save.coins}</span>
        </div>
      </header>

      {/* Shop Scene */}
      <div
        className="relative flex flex-1 flex-col justify-end overflow-hidden"
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelected(null);
        }}
      >
        {/* Cozy 2026 Magic-Arcade Shop Background */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 34%, #fef3c7 0%, #fdba74 36%, #0f766e 100%)',
          }}
        />
        {/* Wooden vertical wall planks */}
        <div
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, #0e1117 0px, #0e1117 3px, transparent 3px, transparent 74px)',
          }}
        />

        {/* Decorative back shelves with tiny glowing bottles */}
        <div className="pointer-events-none absolute inset-x-0 top-[14%] hidden sm:flex justify-between px-6 lg:px-14 opacity-90">
          <div className="flex flex-col items-center">
            <div className="flex items-end gap-3 px-2">
              <div className="h-11 w-6 rounded-t-full border-[2.5px] border-[#0e1117] bg-cyan-400" />
              <div className="h-14 w-7 rounded-t-lg border-[2.5px] border-[#0e1117] bg-rose-400" />
              <div className="h-9 w-8 rounded-full border-[2.5px] border-[#0e1117] bg-amber-300" />
            </div>
            <div className="h-3 w-36 rounded-sm border-[2.5px] border-[#0e1117] bg-[#78350f]" />
          </div>

          <div className="flex flex-col items-center">
            <div className="flex items-end gap-3 px-2">
              <div className="h-10 w-8 rounded-full border-[2.5px] border-[#0e1117] bg-violet-400" />
              <div className="h-14 w-6 rounded-t-full border-[2.5px] border-[#0e1117] bg-emerald-400" />
              <div className="h-11 w-7 rounded-t-lg border-[2.5px] border-[#0e1117] bg-pink-400" />
            </div>
            <div className="h-3 w-36 rounded-sm border-[2.5px] border-[#0e1117] bg-[#78350f]" />
          </div>
        </div>

        {/* Warm hanging bulbs garland */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-around px-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center">
              <div className="h-5 sm:h-7 w-[2.5px] bg-[#0e1117]" />
              <div className="h-4 w-4 sm:h-5 sm:w-5 rounded-full border-[2.5px] border-[#0e1117] bg-amber-200 shadow-[0_0_18px_6px_rgba(254,240,138,0.65)]" />
            </div>
          ))}
        </div>

        {/* Speech bubble above rabbit */}
        <div className="pointer-events-none z-20 mx-auto mb-1 flex justify-center px-3 pt-4 sm:pt-2">
          <div className="ink-panel-sm relative rounded-2xl bg-white px-4 py-1.5 text-center max-w-xs">
            <span className="text-xs sm:text-sm font-extrabold text-[#0e1117]">
              {rabbitMessage}
            </span>
          </div>
        </div>

        {/* Rabbit Shopkeeper Behind the Counter */}
        <div className="pointer-events-none relative z-10 mx-auto -mb-6 sm:-mb-9 flex w-full max-w-[340px] sm:max-w-[400px] justify-center">
          <svg
            viewBox="0 0 280 230"
            className={`h-[clamp(112px,27dvh,255px)] w-auto overflow-visible ${
              rabbitHop ? 'animate-rabbit-hop' : 'animate-rabbit-bob'
            }`}
            aria-label="Кролик продавец"
          >
            {/* Left tall rabbit ear */}
            <g className="animate-ear-l">
              <ellipse
                cx="104"
                cy="50"
                rx="21"
                ry="50"
                fill="#fffaf0"
                stroke="#0e1117"
                strokeWidth="4.5"
              />
              <ellipse cx="104" cy="54" rx="10" ry="34" fill="#fda4af" />
            </g>

            {/* Right tall rabbit ear */}
            <g className="animate-ear-r">
              <ellipse
                cx="176"
                cy="50"
                rx="21"
                ry="50"
                fill="#fffaf0"
                stroke="#0e1117"
                strokeWidth="4.5"
              />
              <ellipse cx="176" cy="54" rx="10" ry="34" fill="#fda4af" />
            </g>

            {/* Shoulders & stylish 2026 teal vest */}
            <path
              d="M66 226 C70 176, 98 158, 140 158 C182 158, 210 176, 214 226 Z"
              fill="#0d9488"
              stroke="#0e1117"
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            {/* Cream shirt front V */}
            <polygon
              points="116,162 164,162 140,210"
              fill="#fef9c3"
              stroke="#0e1117"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            {/* Coral bowtie */}
            <g transform="translate(140, 171)">
              <polygon
                points="-18,-9 -2,0 -18,9"
                fill="#fb7185"
                stroke="#0e1117"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <polygon
                points="18,-9 2,0 18,9"
                fill="#fb7185"
                stroke="#0e1117"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <circle cx="0" cy="0" r="5" fill="#f43f5e" stroke="#0e1117" strokeWidth="3" />
            </g>

            {/* Head */}
            <ellipse
              cx="140"
              cy="122"
              rx="64"
              ry="50"
              fill="#fffaf0"
              stroke="#0e1117"
              strokeWidth="4.5"
            />
            {/* Cheek tufts */}
            <path
              d="M78 128 L66 134 L79 141"
              fill="#fffaf0"
              stroke="#0e1117"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M202 128 L214 134 L201 141"
              fill="#fffaf0"
              stroke="#0e1117"
              strokeWidth="4"
              strokeLinejoin="round"
            />

            {/* Rosy blush cheeks */}
            <ellipse cx="98" cy="134" rx="11" ry="6.5" fill="#fecdd3" opacity="0.85" />
            <ellipse cx="182" cy="134" rx="11" ry="6.5" fill="#fecdd3" opacity="0.85" />

            {/* Eyebrows (raised cheerfully when item is selected) */}
            <path
              d={selected ? 'M100 94 Q114 86 126 93' : 'M102 98 Q114 93 125 97'}
              fill="none"
              stroke="#0e1117"
              strokeWidth="4"
              strokeLinecap="round"
              className="transition-all duration-150"
            />
            <path
              d={selected ? 'M154 93 Q166 86 180 94' : 'M155 97 Q166 93 178 98'}
              fill="none"
              stroke="#0e1117"
              strokeWidth="4"
              strokeLinecap="round"
              className="transition-all duration-150"
            />

            {/* Blinking eyes tracking the selected potion */}
            <g className="animate-blink">
              <ellipse
                cx="114"
                cy="115"
                rx="10"
                ry="13"
                fill="#0e1117"
                transform={`translate(${targetLook.eyeX}, ${targetLook.eyeY})`}
              />
              <circle
                cx={117 + targetLook.eyeX}
                cy={110 + targetLook.eyeY}
                r="3.8"
                fill="#ffffff"
              />
              <ellipse
                cx="166"
                cy="115"
                rx="10"
                ry="13"
                fill="#0e1117"
                transform={`translate(${targetLook.eyeX}, ${targetLook.eyeY})`}
              />
              <circle
                cx={169 + targetLook.eyeX}
                cy={110 + targetLook.eyeY}
                r="3.8"
                fill="#ffffff"
              />
            </g>

            {/* Cute pink nose */}
            <path
              d="M133 128 Q140 124 147 128 L140 135 Z"
              fill="#fb7185"
              stroke="#0e1117"
              strokeWidth="3"
              strokeLinejoin="round"
            />

            {/* Smile / enthusiastic mouth */}
            {selected ? (
              <path
                d="M126 141 Q140 156 154 141 Z"
                fill="#be123c"
                stroke="#0e1117"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
            ) : (
              <path
                d="M125 140 Q133 148 140 138 Q147 148 155 140"
                fill="none"
                stroke="#0e1117"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {/* Buck teeth */}
            <rect
              x="134"
              y="140"
              width="5.5"
              height="6"
              rx="1"
              fill="#ffffff"
              stroke="#0e1117"
              strokeWidth="2"
            />
            <rect
              x="140.5"
              y="140"
              width="5.5"
              height="6"
              rx="1"
              fill="#ffffff"
              stroke="#0e1117"
              strokeWidth="2"
            />

            {/* Small whiskers */}
            <g stroke="#0e1117" strokeWidth="2.4" strokeLinecap="round" opacity="0.65">
              <line x1="88" y1="127" x2="72" y2="123" />
              <line x1="88" y1="134" x2="70" y2="136" />
              <line x1="192" y1="127" x2="208" y2="123" />
              <line x1="192" y1="134" x2="210" y2="136" />
            </g>

            {/* Left arm sleeve */}
            <path
              d={
                targetLook.pawSide === 'left'
                  ? 'M78 188 Q68 205 64 218'
                  : 'M78 188 Q82 204 88 214'
              }
              fill="none"
              stroke="#0d9488"
              strokeWidth="24"
              strokeLinecap="round"
              className="transition-all duration-200"
            />
            {/* Right arm sleeve */}
            <path
              d={
                targetLook.pawSide === 'right'
                  ? 'M202 188 Q212 205 216 218'
                  : 'M202 188 Q198 204 192 214'
              }
              fill="none"
              stroke="#0d9488"
              strokeWidth="24"
              strokeLinecap="round"
              className="transition-all duration-200"
            />
          </svg>
        </div>

        {/* Wooden Counter (Прилавок) with Potions */}
        <div className="relative z-20 mx-auto w-full max-w-4xl">
          {/* Elevated center abilities tray on the counter */}
          <div className="relative z-20 mx-auto -mb-3 flex w-fit flex-col items-center">
            <div className="rounded-t-xl border-[2.5px] border-b-0 border-[#0e1117] bg-rose-500 px-3 py-0.5 text-[10px] sm:text-xs font-black tracking-wide text-white uppercase">
              Способности
            </div>
            <div className="ink-panel-sm relative flex min-h-[76px] sm:min-h-[86px] min-w-[168px] sm:min-w-[210px] items-end justify-center gap-3 sm:gap-5 rounded-2xl bg-gradient-to-b from-amber-100 to-amber-300 px-4 pb-2 pt-2">
              {/* Rabbit paw resting directly on the abilities tray when a charm is selected */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 z-10 transition-all duration-200 ease-out"
                style={{
                  left: selected?.kind === 'charm' && selected.index === 0 ? '32%' : '68%',
                  transform:
                    selected?.kind === 'charm'
                      ? 'translate(-50%, 0px) scale(1)'
                      : 'translate(-50%, -22px) scale(0.55)',
                  opacity: selected?.kind === 'charm' ? 1 : 0,
                }}
              >
                <div className="absolute inset-x-1 bottom-0 h-2.5 rounded-full bg-[#0e1117]/30 blur-[1px]" />
                <svg viewBox="0 0 64 52" className="h-10 w-12 sm:h-11 sm:w-14">
                  <rect
                    x="18"
                    y="0"
                    width="28"
                    height="14"
                    rx="4"
                    fill="#0d9488"
                    stroke="#0e1117"
                    strokeWidth="3.5"
                  />
                  <path
                    d="M14 14 C10 22, 11 39, 20 44 C26 48, 38 48, 44 44 C53 39, 54 22, 50 14 Z"
                    fill="#fffaf0"
                    stroke="#0e1117"
                    strokeWidth="3.8"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M25 32 L25 43 M39 32 L39 43"
                    stroke="#0e1117"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              {charmSlots.every((c) => c === null) ? (
                <span className="py-4 text-xs font-extrabold text-amber-900">
                  Всё куплено!
                </span>
              ) : (
                charmSlots.map((charmId, idx) => {
                  const slotKey = `c-${idx}`;
                  const charm = charmId ? getCharm(charmId) : null;
                  const isSelected =
                    selected?.kind === 'charm' && selected.index === idx && selected.id === charmId;
                  const isVanishing = vanishingKey === slotKey;
                  const isSpawning = spawningKey === slotKey;
                  const showSparkle = sparkleKey === slotKey;

                  if (!charm) {
                    return (
                      <div
                        key={slotKey}
                        className="flex h-16 w-14 sm:h-18 sm:w-16 items-end justify-center"
                      >
                        <div className="h-2.5 w-11 rounded-full bg-[#78350f]/25" />
                      </div>
                    );
                  }

                  return (
                    <button
                      key={slotKey}
                      type="button"
                      onClick={() => handleSelectCharm(idx, charm.id)}
                      aria-label={`Способность ${charm.name}, ${charm.price} монет`}
                      className={`group relative z-20 flex h-[74px] w-[66px] sm:h-[86px] sm:w-[76px] flex-col items-center justify-end rounded-xl focus:outline-none ${
                        isSelected ? 'z-30 ring-4 ring-amber-300 bg-amber-200/35' : ''
                      }`}
                    >
                      {showSparkle && (
                        <Sparkles className="animate-sparkle-pop pointer-events-none absolute -top-2 h-9 w-9 text-amber-400" />
                      )}
                      <div
                        className={`h-[56px] w-[50px] sm:h-[66px] sm:w-[58px] ${
                          isVanishing
                            ? 'animate-potion-vanish'
                            : isSpawning
                              ? 'animate-potion-spawn'
                              : isSelected
                                ? '-translate-y-2 transition-transform duration-150'
                                : 'animate-potion-float group-hover:-translate-y-1 transition-transform'
                        }`}
                        style={{ animationDelay: `${idx * 0.3}s` }}
                      >
                        <CharmPotionSvg
                          color={charm.color}
                          accent={charm.accent}
                          selected={isSelected}
                          isCookie={charm.id === 'astral_cookie'}
                        />
                      </div>
                      <span
                        className={`mt-0.5 flex items-center gap-0.5 rounded-md border-2 border-[#0e1117] px-1.5 py-0 text-[10px] sm:text-xs font-black font-mono-num ${
                          isSelected
                            ? 'bg-amber-400 text-[#0e1117]'
                            : 'bg-white text-[#0e1117]'
                        }`}
                      >
                        <Coins className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                        {charm.price}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Main Counter Tabletop with 3 Weapon Potions */}
          <div className="relative border-t-[4px] border-x-[3px] border-[#0e1117] bg-gradient-to-b from-[#d97706] via-[#b45309] to-[#78350f] px-3 sm:px-8 pt-3 pb-3 sm:rounded-t-3xl shadow-[inset_0_5px_0_rgba(254,243,199,0.4)]">
            <div className="relative mx-auto grid max-w-2xl grid-cols-3 items-end justify-items-center gap-2 sm:gap-6">
              {/* Rabbit paw resting directly on the wooden counter next to the selected weapon */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-5 z-20 transition-all duration-200 ease-out"
                style={{
                  left:
                    selected?.kind === 'weapon'
                      ? selected.index === 0
                        ? '16.6%'
                        : selected.index === 1
                          ? '50%'
                          : '83.3%'
                      : '50%',
                  transform:
                    selected?.kind === 'weapon'
                      ? 'translate(-50%, 0px) scale(1)'
                      : 'translate(-50%, -24px) scale(0.55)',
                  opacity: selected?.kind === 'weapon' ? 1 : 0,
                }}
              >
                <div className="absolute inset-x-1 bottom-0 h-3 rounded-full bg-[#0e1117]/35 blur-[1px]" />
                <svg viewBox="0 0 64 52" className="h-11 w-14 sm:h-12 sm:w-16">
                  <rect
                    x="18"
                    y="0"
                    width="28"
                    height="14"
                    rx="4"
                    fill="#0d9488"
                    stroke="#0e1117"
                    strokeWidth="3.5"
                  />
                  <path
                    d="M14 14 C10 22, 11 39, 20 44 C26 48, 38 48, 44 44 C53 39, 54 22, 50 14 Z"
                    fill="#fffaf0"
                    stroke="#0e1117"
                    strokeWidth="3.8"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M25 32 L25 43 M39 32 L39 43"
                    stroke="#0e1117"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              {weaponSlots.map((weaponId, idx) => {
                const slotKey = `w-${idx}`;
                const weapon = weaponId ? getWeapon(weaponId) : null;
                const isSelected =
                  selected?.kind === 'weapon' && selected.index === idx && selected.id === weaponId;
                const isVanishing = vanishingKey === slotKey;
                const isSpawning = spawningKey === slotKey;
                const showSparkle = sparkleKey === slotKey;

                if (!weapon) {
                  return (
                    <div
                      key={slotKey}
                      className="flex h-[88px] sm:h-[104px] w-full max-w-[110px] flex-col items-center justify-end pb-1"
                    >
                      <div className="h-3 w-14 rounded-full bg-[#451a03]/45" />
                      <span className="mt-1 text-[10px] font-bold text-amber-100/75">
                        {remainingWeapons === 0 && idx === 1 ? 'Всё куплено!' : ''}
                      </span>
                    </div>
                  );
                }

                return (
                  <button
                    key={slotKey}
                    type="button"
                    onClick={() => handleSelectWeapon(idx, weapon.id)}
                    aria-label={`Оружие ${weapon.name}, ${weapon.price} монет`}
                    className={`group relative z-20 flex h-[92px] sm:h-[108px] w-full max-w-[112px] flex-col items-center justify-end rounded-2xl focus:outline-none ${
                      isSelected ? 'z-30 ring-4 ring-amber-300 bg-amber-200/30' : ''
                    }`}
                  >
                    {/* Coaster shadow under bottle */}
                    <div className="pointer-events-none absolute bottom-5 h-3 w-14 sm:w-16 rounded-full bg-[#451a03]/55" />
                    {showSparkle && (
                      <Sparkles className="animate-sparkle-pop pointer-events-none absolute -top-2 h-10 w-10 text-amber-300" />
                    )}
                    <div
                      className={`relative z-10 h-[66px] w-[54px] sm:h-[78px] sm:w-[64px] ${
                        isVanishing
                          ? 'animate-potion-vanish'
                          : isSpawning
                            ? 'animate-potion-spawn'
                            : isSelected
                              ? '-translate-y-2.5 transition-transform duration-150'
                              : 'animate-potion-float group-hover:-translate-y-1.5 transition-transform'
                      }`}
                      style={{ animationDelay: `${idx * 0.25}s` }}
                    >
                      <WeaponPotionSvg
                        color={weapon.color}
                        accent={weapon.accent}
                        selected={isSelected}
                      />
                    </div>
                    <div
                      className={`relative z-10 mt-1 flex items-center gap-1 rounded-lg border-2 border-[#0e1117] px-2 py-0.5 text-[11px] sm:text-xs font-black font-mono-num shadow-[0_2px_0_#0e1117] ${
                        isSelected
                          ? 'bg-amber-400 text-[#0e1117]'
                          : 'bg-[#fffbeb] text-[#0e1117]'
                      }`}
                    >
                      <Coins className="h-3 w-3" />
                      <span>{weapon.price}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Front Counter Apron: Info & Price Card OR compact counter plaque */}
          <div className="border-t-[4px] border-[#0e1117] bg-[#451a03] safe-px safe-pb pt-3 min-h-[118px] sm:min-h-[126px] flex items-center justify-center">
            {selected ? (
              <div className="animate-pop-in ink-panel-sm flex w-full max-w-2xl flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl bg-[#fffbeb] px-3.5 py-2.5">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-[2.5px] border-[#0e1117]"
                    style={{ backgroundColor: activeItemColor }}
                  >
                    {selected.kind === 'weapon' ? (
                      <Sparkles className="h-5 w-5 text-white" />
                    ) : (
                      <Shield className="h-5 w-5 text-white" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-sm sm:text-base font-black text-[#0e1117] truncate">
                        {activeItemName}
                      </h2>
                      <span className="hidden sm:inline text-xs font-bold text-slate-500 whitespace-nowrap">
                        {activeItemTag}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-500 sm:hidden">
                      {activeItemTag}
                    </p>
                    <p className="mt-0.5 text-xs sm:text-sm text-slate-700 leading-snug">
                      {activeItemDesc}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canAffordSelected}
                    onClick={handleBuySelected}
                    className="ink-btn flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs sm:text-sm font-black text-[#0e1117] whitespace-nowrap"
                  >
                    <Coins className="h-4 w-4" />
                    <span>
                      {canAffordSelected
                        ? `Купить · ${activeItemPrice}`
                        : `Нужно ${activeItemPrice}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    aria-label="Закрыть описание"
                    className="ink-btn flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-slate-200 text-[#0e1117]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-center text-xs sm:text-sm font-bold text-amber-100">
                <span>
                  Оружие: <strong className="text-amber-300 font-mono-num">{activeOwnedWeapons.length}/{WEAPONS.length}</strong>
                </span>
                <span aria-hidden="true" className="text-amber-400/50">•</span>
                <span>
                  Способности: <strong className="text-amber-300 font-mono-num">{activeOwnedCharms.length}/{CHARMS.length}</strong>
                </span>
                <span aria-hidden="true" className="hidden sm:inline text-amber-400/50">•</span>
                <span className="text-amber-200/90">
                  {coopActive
                    ? 'Стик/LB переключают покупателя · Кто купил, тот и носит'
                    : 'Надеть купленное можно в «Экипировке» на острове'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};


