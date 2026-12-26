import React, { useMemo, useState } from 'react';
import { FAMILY_INFO, PERSONALITIES, RANK_COLORS, SKILL_TREES } from '../data/skillsAndTraits';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import { getShopInventory } from '../systems/monsterLogic';
import { MonsterInstance, ShopItem, ShopItemType } from '../types/game';
import { sfx } from '../utils/sound';

interface ShopPanelProps {
  battleNumber: number;
  masterPoints: number;
  ownedRoster: { mon: MonsterInstance; locationLabel: string }[];
  onBuyEgg: (item: ShopItem) => void;
  onApplyItemToMonster: (item: ShopItem, targetUid: string, replaceTreeId?: string) => void;
}

export const ShopPanel: React.FC<ShopPanelProps> = ({
  battleNumber,
  masterPoints,
  ownedRoster,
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
      const firstUid = ownedRoster[0]?.mon.uid ?? '';
      setSelectedTargetUid(firstUid);
      setReplaceTreeId('');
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
    <div className="flex flex-col gap-4">
      {/* Shop Header */}
      <div className="dq-window-gold p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-amber-300">
            🎀 アゲぴぴの育成ショップ（マスターポイント交換所）
          </h3>
          <p className="text-xs text-slate-300">
            ポイントは挑戦の外へ持ち出せません！特殊配合の材料は<strong>タマゴ</strong>、回復やみがわりは<strong>スキルの証</strong>で揃えましょう。
            {nextUnlockBattle && (
              <span className="ml-2 text-sky-300 font-bold">
                （次回ラインナップ追加：第{nextUnlockBattle}戦）
              </span>
            )}
          </p>
        </div>
        <div className="px-4 py-1.5 rounded-xl bg-slate-950 border-2 border-amber-400 text-amber-300 font-black text-base">
          所持MP：{masterPoints.toLocaleString()} pt
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'egg' as const, label: '🥚 系統×ランク指定タマゴ' },
          { id: 'scroll' as const, label: '📜 スキルの証' },
          { id: 'seed' as const, label: '🌱 タネ・きのみ' },
          { id: 'books' as const, label: '📘 経験値の書・性格の本' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              sfx.cursor();
              setTab(t.id);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-black border-2 transition ${
              tab === t.id
                ? 'bg-amber-400 text-slate-950 border-white'
                : 'bg-slate-900/90 text-slate-200 border-slate-600 hover:border-amber-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Target Monster Selection Modal / Box when applying Scroll / Seed / Book */}
      {pendingItem && (
        <div className="dq-window-gold p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="font-black text-amber-300 text-sm">
              『{pendingItem.name}』（{pendingItem.cost} pt）を使うモンスターを選択：
            </div>
            <button
              onClick={() => setPendingItem(null)}
              className="dq-btn px-2.5 py-1 text-xs text-slate-300"
            >
              キャンセル
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {ownedRoster.map(({ mon, locationLabel }) => {
              const sp = SPECIES_MAP[mon.speciesId];
              const active = selectedTargetUid === mon.uid;
              const alreadyHasScroll =
                pendingItem.type === 'scroll' &&
                mon.skillTrees.some((t) => t.treeId === pendingItem.scrollTreeId);
              return (
                <button
                  key={mon.uid}
                  disabled={alreadyHasScroll}
                  onClick={() => {
                    sfx.cursor();
                    setSelectedTargetUid(mon.uid);
                    setReplaceTreeId(mon.skillTrees.length >= 3 ? mon.skillTrees[2].treeId : '');
                  }}
                  className={`p-2.5 rounded-lg border text-left transition ${
                    active
                      ? 'bg-amber-500/25 border-amber-300'
                      : 'bg-slate-900/90 border-slate-700 hover:border-slate-500'
                  } ${alreadyHasScroll ? 'opacity-35 cursor-not-allowed' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-black text-xs text-white">
                      {FAMILY_INFO[sp.family].icon} {mon.nickname} (Lv.{mon.level})
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 bg-slate-800 rounded text-slate-300">
                      {locationLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    性格：{PERSONALITIES[mon.personality].name} / スキル：{mon.skillTrees.map((t) => SKILL_TREES[t.treeId]?.name).join('・')}
                  </div>
                  {alreadyHasScroll && (
                    <div className="text-[10px] text-rose-400 font-bold mt-0.5">※すでに習得済み</div>
                  )}
                </button>
              );
            })}
          </div>

          {pendingItem.type === 'scroll' && targetMonster && targetMonster.skillTrees.length >= 3 && (
            <div className="bg-slate-950/80 p-2.5 rounded border border-amber-400/50 text-xs flex flex-wrap items-center gap-2">
              <span className="text-amber-300 font-bold">
                スキル枠が3つ埋まっています。入れ替えるスキルを選択：
              </span>
              {targetMonster.skillTrees.map((st) => (
                <button
                  key={st.treeId}
                  onClick={() => setReplaceTreeId(st.treeId)}
                  className={`px-2.5 py-1 rounded border font-bold ${
                    replaceTreeId === st.treeId
                      ? 'bg-rose-600 border-white text-white'
                      : 'bg-slate-800 border-slate-600 text-slate-300'
                  }`}
                >
                  {SKILL_TREES[st.treeId]?.name} ({st.points}pt) を忘れる
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <button
              onClick={handleConfirmUse}
              disabled={!targetMonster}
              className="px-5 py-2 rounded-xl bg-amber-400 text-slate-950 font-black text-xs hover:brightness-110"
            >
              購入して使用する（-{pendingItem.cost} pt）
            </button>
          </div>
        </div>
      )}

      {/* Items Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {filteredItems.map((item) => {
          const canAfford = masterPoints >= item.cost;
          return (
            <div
              key={item.id}
              className="dq-window p-3 flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-black text-xs sm:text-sm text-white flex items-center gap-1.5">
                    {item.eggRank && (
                      <span className={`px-1.5 py-0.5 text-[10px] rounded border ${RANK_COLORS[item.eggRank]}`}>
                        {item.eggRank}
                      </span>
                    )}
                    <span>{item.name}</span>
                  </div>
                  <span className={`font-black text-xs shrink-0 ${canAfford ? 'text-amber-300' : 'text-rose-400'}`}>
                    {item.cost} pt
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{item.desc}</p>
              </div>
              <button
                disabled={!canAfford}
                onClick={() => handleSelectShopItem(item)}
                className="dq-btn w-full py-1.5 text-xs font-black text-amber-200"
              >
                {item.type === 'egg' ? 'タマゴを購入・孵化する' : '購入して使う'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
