import React, { useMemo, useState } from 'react';
import { FAMILY_INFO, PERSONALITIES, RANK_COLORS, SKILL_TREES } from '../data/skillsAndTraits';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import { getShopInventory } from '../systems/monsterLogic';
import { MonsterInstance, ShopItem, ShopItemType } from '../types/game';
import { sfx } from '../utils/sound';
import { MonsterPortrait } from './MonsterPortrait';

interface ShopPanelProps {
  battleNumber: number;
  masterPoints: number;
  ownedRoster: { mon: MonsterInstance; locationLabel: string }[];
  onFocusMonster?: (uid: string) => void;
  onBuyEgg: (item: ShopItem) => void;
  onApplyItemToMonster: (item: ShopItem, targetUid: string, replaceTreeId?: string) => void;
}

export const ShopPanel: React.FC<ShopPanelProps> = ({
  battleNumber,
  masterPoints,
  ownedRoster,
  onFocusMonster,
  onBuyEgg,
  onApplyItemToMonster,
}) => {
  const [tab, setTab] = useState<'egg' | 'scroll' | 'seed' | 'books'>('egg');
  const [pendingItem, setPendingItem] = useState<ShopItem | null>(null);
  const [selectedTargetUid, setSelectedTargetUid] = useState<string>('');
  const [replaceTreeId, setReplaceTreeId] = useState<string>('');

  const inventory = useMemo(() => getShopInventory(battleNumber), [battleNumber]);

  const filteredItems = useMemo(() => {
    const matchTypes: Record<typeof tab, ShopItemType[]> = {
      egg: ['egg'],
      scroll: ['scroll'],
      seed: ['seed'],
      books: ['exp_book', 'personality_book'],
    };
    return inventory.filter((it) => matchTypes[tab].includes(it.type));
  }, [inventory, tab]);

  const nextUnlockBattle = useMemo(() => {
    const milestones = [2, 3, 5, 10, 15, 20, 25, 30];
    return milestones.find((m) => m > battleNumber) ?? null;
  }, [battleNumber]);

  const targetMonster = useMemo(
    () => ownedRoster.find((r) => r.mon.uid === selectedTargetUid)?.mon ?? null,
    [ownedRoster, selectedTargetUid]
  );

  const handleSelectShopItem = (item: ShopItem) => {
    if (masterPoints < item.cost) {
      sfx.cancel();
      return;
    }
    if (item.type === 'egg') {
      sfx.synthesis();
      onBuyEgg(item);
    } else {
      sfx.cursor();
      setPendingItem(item);
      const first = ownedRoster[0]?.mon;
      if (first) {
        setSelectedTargetUid(first.uid);
        setReplaceTreeId(first.skillTrees.length >= 3 ? first.skillTrees[2].treeId : '');
        onFocusMonster?.(first.uid);
      }
    }
  };

  const handleConfirmUse = () => {
    if (!pendingItem || !targetMonster) return;
    if (pendingItem.type === 'scroll' && pendingItem.scrollTreeId) {
      const alreadyHas = targetMonster.skillTrees.some((t) => t.treeId === pendingItem.scrollTreeId);
      if (alreadyHas) {
        sfx.cancel();
        return;
      }
      if (targetMonster.skillTrees.length >= 3 && !replaceTreeId) {
        sfx.cancel();
        return;
      }
    }
    sfx.heal();
    onApplyItemToMonster(pendingItem, targetMonster.uid, replaceTreeId || undefined);
    setPendingItem(null);
  };

  return (
    <div className="flex flex-col h-full min-h-0 gap-2 text-xs">
      {/* Compact Category Tabs + MP Counter */}
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex gap-1 overflow-x-auto">
          {[
            { id: 'egg' as const, label: '🥚 タマゴ' },
            { id: 'scroll' as const, label: '📜 スキル証' },
            { id: 'seed' as const, label: '🌱 タネ' },
            { id: 'books' as const, label: '📘 書・性格' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => {
                sfx.cursor();
                setPendingItem(null);
                setTab(t.id);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border shrink-0 transition ${
                tab === t.id
                  ? 'bg-amber-400 text-slate-950 border-white'
                  : 'bg-slate-900/90 text-slate-300 border-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {nextUnlockBattle && (
            <span className="hidden sm:inline text-[10px] text-sky-300 font-bold">
              次追加:{nextUnlockBattle}戦
            </span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-amber-400 text-amber-300 font-black text-xs">
            💎 {masterPoints.toLocaleString()} MP
          </span>
        </div>
      </div>

      {/* Inline Monster Target Selector OR Compact Item Grid */}
      <div className="flex-1 overflow-y-auto min-h-0 pr-0.5">
        {pendingItem ? (
          <div className="bg-slate-900/90 p-2.5 rounded-xl border border-amber-400/70 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-black text-amber-300 text-xs">
                『{pendingItem.name}』(-{pendingItem.cost}MP) の使用先：
              </span>
              <button
                onClick={() => setPendingItem(null)}
                className="dq-btn px-2 py-0.5 text-[10px]"
              >
                戻る
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {ownedRoster.map(({ mon, locationLabel }) => {
                const sp = SPECIES_MAP[mon.speciesId];
                const active = selectedTargetUid === mon.uid;
                const alreadyHas =
                  pendingItem.type === 'scroll' &&
                  mon.skillTrees.some((t) => t.treeId === pendingItem.scrollTreeId);
                return (
                  <button
                    key={mon.uid}
                    disabled={alreadyHas}
                    onClick={() => {
                      sfx.cursor();
                      setSelectedTargetUid(mon.uid);
                      setReplaceTreeId(mon.skillTrees.length >= 3 ? mon.skillTrees[2].treeId : '');
                      onFocusMonster?.(mon.uid);
                    }}
                    className={`p-1.5 rounded-xl border flex items-center gap-2 text-left ${
                      active
                        ? 'bg-amber-500/25 border-amber-300'
                        : 'bg-slate-950/80 border-slate-700'
                    } ${alreadyHas ? 'opacity-35' : ''}`}
                  >
                    <MonsterPortrait
                      speciesId={sp.id}
                      size={mon.size}
                      selected={active}
                      badgeText={locationLabel.slice(0, 3)}
                      className="w-10 h-10"
                    />
                    <div className="min-w-0">
                      <div className="font-black text-white text-[11px] truncate">{mon.nickname}</div>
                      <div className="text-[9px] text-slate-300 truncate">
                        Lv.{mon.level} ・ {PERSONALITIES[mon.personality].name}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {pendingItem.type === 'scroll' && targetMonster && targetMonster.skillTrees.length >= 3 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <span className="text-amber-300 font-bold">忘れるスキル：</span>
                {targetMonster.skillTrees.map((st) => (
                  <button
                    key={st.treeId}
                    onClick={() => setReplaceTreeId(st.treeId)}
                    className={`px-2 py-0.5 rounded border font-bold ${
                      replaceTreeId === st.treeId
                        ? 'bg-rose-600 border-white text-white'
                        : 'bg-slate-800 border-slate-600 text-slate-300'
                    }`}
                  >
                    {SKILL_TREES[st.treeId]?.name}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={handleConfirmUse}
              disabled={!targetMonster}
              className="dq-btn-cta w-full py-2 rounded-xl font-black text-xs"
            >
              購入して使用する（-{pendingItem.cost} MP）
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {filteredItems.map((item) => {
              const canAfford = masterPoints >= item.cost;
              return (
                <button
                  key={item.id}
                  disabled={!canAfford}
                  onClick={() => handleSelectShopItem(item)}
                  className="bg-slate-900/85 hover:bg-slate-800/95 disabled:opacity-40 p-2 rounded-xl border border-slate-700 hover:border-amber-400 text-left flex flex-col justify-between gap-1 transition"
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <div className="flex items-center gap-1 min-w-0">
                      {item.eggRank && (
                        <span className={`px-1 text-[9px] rounded border shrink-0 ${RANK_COLORS[item.eggRank]}`}>
                          {item.eggRank}
                        </span>
                      )}
                      {item.eggFamily && (
                        <span className="text-xs shrink-0">{FAMILY_INFO[item.eggFamily].icon}</span>
                      )}
                      <span className="font-black text-[11px] text-white truncate">{item.name}</span>
                    </div>
                    <span className={`font-black text-[11px] shrink-0 ${canAfford ? 'text-amber-300' : 'text-rose-400'}`}>
                      {item.cost}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 line-clamp-1">{item.desc}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
