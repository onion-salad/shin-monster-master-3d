import React, { useState } from 'react';
import {
  FAMILY_INFO,
  RANK_COLORS,
  SKILL_TREES,
  SP_SKILL_COMBOS,
  TRAITS,
} from '../data/skillsAndTraits';
import {
  FOUR_GRANDPARENT_RECIPES,
  MILESTONE_REWARDS,
  SPECIAL_RECIPES,
  SPECIES_LIST,
  SPECIES_MAP,
} from '../data/speciesAndRecipes';
import { MetaProgress } from '../types/game';
import { sfx } from '../utils/sound';
import { MonsterPortrait } from './MonsterPortrait';

interface SystemMenuModalProps {
  open: boolean;
  onClose: () => void;
  muted: boolean;
  onToggleMute: () => void;
  battleSpeed: 1 | 2 | 3;
  onChangeBattleSpeed: (spd: 1 | 2 | 3) => void;
  autoCameraCuts: boolean;
  onToggleAutoCamera: () => void;
  meta: MetaProgress;
  canSuspendToTitle: boolean;
  onSuspendToTitle: () => void;
  canRetireRun: boolean;
  onRetireRun: () => void;
  onPreviewSpeciesIn3D?: (speciesId: string) => void;
}

export const SystemMenuModal: React.FC<SystemMenuModalProps> = ({
  open,
  onClose,
  muted,
  onToggleMute,
  battleSpeed,
  onChangeBattleSpeed,
  autoCameraCuts,
  onToggleAutoCamera,
  meta,
  canSuspendToTitle,
  onSuspendToTitle,
  canRetireRun,
  onRetireRun,
  onPreviewSpeciesIn3D,
}) => {
  const [tab, setTab] = useState<'settings' | 'recipes' | 'codex' | 'rewards'>('settings');
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('dread_nova_lord');
  const [confirmRetire, setConfirmRetire] = useState(false);

  if (!open) return null;
  const codexSp = SPECIES_MAP[selectedSpeciesId] ?? SPECIES_LIST[0];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 safe-top safe-bottom pointer-events-auto">
      <div className="dq-window-gold w-full max-w-3xl h-[82dvh] max-h-[640px] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-slate-700/80 flex items-center justify-between bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-amber-400 font-black text-base">☰ システムメニュー</span>
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              最高連勝 {meta.bestStreak}/50 ・ 制覇 {meta.totalClears}回
            </span>
          </div>
          <button
            onClick={() => {
              sfx.cancel();
              onClose();
            }}
            className="dq-btn px-3 py-1 text-xs font-black text-white"
          >
            ✕ 閉じる
          </button>
        </div>

        {/* Modal Sub-Navigation Tabs */}
        <div className="grid grid-cols-4 gap-1.5 p-2.5 bg-slate-950/40 border-b border-slate-800 shrink-0">
          {[
            { id: 'settings' as const, label: '⚙️ 設定・中断' },
            { id: 'recipes' as const, label: '📜 配合レシピ' },
            { id: 'codex' as const, label: '📖 モンスター図鑑' },
            { id: 'rewards' as const, label: '🏆 報酬・ルール' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => {
                sfx.cursor();
                setTab(t.id);
              }}
              className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-black border transition ${
                tab === t.id
                  ? 'bg-amber-400 text-slate-950 border-white'
                  : 'bg-slate-900/90 text-slate-300 border-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Body (Internal Scroll Only) */}
        <div className="flex-1 overflow-y-auto p-3.5 text-xs space-y-3">
          {tab === 'settings' && (
            <div className="space-y-3">
              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-700 flex items-center justify-between">
                <div>
                  <div className="font-black text-white text-sm">サウンド効果音（SE）</div>
                  <div className="text-[11px] text-slate-400">コマンド音・攻撃ヒット・配合ファンファーレ</div>
                </div>
                <button
                  onClick={onToggleMute}
                  className={`px-4 py-2 rounded-lg font-black border ${
                    !muted
                      ? 'bg-emerald-400 text-slate-950 border-white'
                      : 'bg-slate-800 text-slate-400 border-slate-600'
                  }`}
                >
                  {muted ? '🔇 OFF' : '🔊 ON'}
                </button>
              </div>

              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-700 flex items-center justify-between">
                <div>
                  <div className="font-black text-white text-sm">バトル演出スピード</div>
                  <div className="text-[11px] text-slate-400">周回時は2倍・3倍速がおすすめ</div>
                </div>
                <div className="flex gap-1.5">
                  {([1, 2, 3] as const).map((spd) => (
                    <button
                      key={spd}
                      onClick={() => {
                        sfx.cursor();
                        onChangeBattleSpeed(spd);
                      }}
                      className={`px-3 py-1.5 rounded-lg font-black border ${
                        battleSpeed === spd
                          ? 'bg-amber-400 text-slate-950 border-white'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-700 flex items-center justify-between">
                <div>
                  <div className="font-black text-white text-sm">ダイナミックカメラ演出</div>
                  <div className="text-[11px] text-slate-400">攻撃・特技発動時の自動カメラカット＆振動</div>
                </div>
                <button
                  onClick={() => {
                    sfx.cursor();
                    onToggleAutoCamera();
                  }}
                  className={`px-4 py-2 rounded-lg font-black border ${
                    autoCameraCuts
                      ? 'bg-sky-400 text-slate-950 border-white'
                      : 'bg-slate-800 text-slate-400 border-slate-600'
                  }`}
                >
                  {autoCameraCuts ? '🎥 ON' : '固定'}
                </button>
              </div>

              <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-300">
                💡 <strong>3Dカメラ操作ヒント：</strong> 画面中央の3D空間をドラッグ／スワイプすると自由にアングル回転でき、右上の「🎥 視点」ボタンで全体・アップ・臨場・俯瞰カメラを切り替えられます。
              </div>

              {canSuspendToTitle && (
                <button
                  onClick={() => {
                    sfx.confirm();
                    onClose();
                    onSuspendToTitle();
                  }}
                  className="dq-btn w-full py-3 text-sm font-black text-emerald-300"
                >
                  💾 オートセーブしてタイトル画面へ中断する
                </button>
              )}

              {canRetireRun && (
                <div className="pt-1">
                  {!confirmRetire ? (
                    <button
                      onClick={() => setConfirmRetire(true)}
                      className="w-full py-2.5 rounded-xl bg-rose-950/70 border border-rose-500/60 text-rose-300 font-bold"
                    >
                      🏳️ 現在の挑戦をリタイア（降参）する
                    </button>
                  ) : (
                    <div className="p-3 rounded-xl bg-rose-950/90 border border-rose-400 flex items-center justify-between gap-2">
                      <span className="text-rose-200 font-bold">本当にリタイアしますか？（第1戦からやり直し）</span>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => setConfirmRetire(false)}
                          className="dq-btn px-3 py-1.5"
                        >
                          戻る
                        </button>
                        <button
                          onClick={() => {
                            setConfirmRetire(false);
                            onClose();
                            onRetireRun();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-black"
                        >
                          降参確定
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'recipes' && (
            <div className="space-y-4">
              <div>
                <div className="font-black text-fuchsia-300 text-sm mb-2">👑 Xランク・祖父母4体配合レシピ</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {FOUR_GRANDPARENT_RECIPES.map((r, i) => {
                    const sp = SPECIES_MAP[r.resultId];
                    return (
                      <div key={i} className="bg-slate-900/90 p-2.5 rounded-xl border border-fuchsia-500/40 flex items-center gap-2.5">
                        <MonsterPortrait speciesId={r.resultId} className="w-12 h-12" />
                        <div>
                          <div className="font-black text-fuchsia-200">{sp?.name}</div>
                          <div className="text-[10px] text-slate-300">{r.label}</div>
                          <div className="text-[10px] text-amber-300">親{r.minParentRank}ランク以上</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="font-black text-sky-300 text-sm mb-2">✦ SPスキル合体進化（両親で両方MAXにして配合）</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SP_SKILL_COMBOS.map((c, i) => (
                    <div key={i} className="bg-slate-900/90 p-2.5 rounded-xl border border-sky-500/40">
                      <div className="font-black text-sky-300">⇒ {SKILL_TREES[c.resultTreeId]?.name}</div>
                      <div className="text-[11px] text-slate-300">
                        {SKILL_TREES[c.treeA]?.name} (MAX) × {SKILL_TREES[c.treeB]?.name} (MAX)
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-black text-amber-300 text-sm mb-2">★ 特殊2体配合レシピ（全{SPECIAL_RECIPES.length}種）</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SPECIAL_RECIPES.map((r, i) => {
                    const sp = SPECIES_MAP[r.resultId];
                    return (
                      <div key={i} className="bg-slate-900/85 p-2 rounded-xl border border-slate-700 flex items-center gap-2.5">
                        <MonsterPortrait speciesId={r.resultId} className="w-11 h-11" />
                        <div className="min-w-0">
                          <div className="font-black text-amber-200 truncate">
                            ⇒ {sp?.name} ({sp?.rank})
                          </div>
                          <div className="text-[10px] text-slate-300 truncate">{r.label}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'codex' && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7 grid grid-cols-4 sm:grid-cols-5 gap-1.5 max-h-72 sm:max-h-[430px] overflow-y-auto pr-1">
                {SPECIES_LIST.map((sp) => (
                  <button
                    key={sp.id}
                    onClick={() => {
                      sfx.cursor();
                      setSelectedSpeciesId(sp.id);
                    }}
                    className="flex flex-col items-center gap-0.5 p-1 rounded-xl bg-slate-900/70 hover:bg-slate-800"
                  >
                    <MonsterPortrait
                      speciesId={sp.id}
                      selected={selectedSpeciesId === sp.id}
                      className="w-12 h-12"
                    />
                    <span className="text-[9px] font-bold text-slate-200 truncate w-full text-center">
                      {sp.name}
                    </span>
                  </button>
                ))}
              </div>

              <div className="sm:col-span-5 bg-slate-900/90 p-3 rounded-xl border border-amber-400/50 flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <MonsterPortrait speciesId={codexSp.id} className="w-16 h-16" selected />
                  <div>
                    <div className="text-[10px] text-amber-300 font-bold">{codexSp.title}</div>
                    <div className="text-base font-black text-white">{codexSp.name}</div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className={`px-1.5 py-0.2 text-[10px] rounded border ${RANK_COLORS[codexSp.rank]}`}>
                        {codexSp.rank}ランク
                      </span>
                      <span className="text-[11px] text-slate-300">
                        {FAMILY_INFO[codexSp.family].icon} {FAMILY_INFO[codexSp.family].name}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">{codexSp.lore}</p>
                <div className="text-[11px] space-y-1 bg-slate-950/70 p-2 rounded-lg border border-slate-800">
                  <div>
                    <span className="text-amber-300 font-bold">固有スキル：</span>
                    {SKILL_TREES[codexSp.innateSkillId]?.name}
                  </div>
                  <div>
                    <span className="text-sky-300 font-bold">S特性：</span>
                    {codexSp.traitsS.map((t) => TRAITS[t].name).join(' / ')}
                  </div>
                  <div>
                    <span className="text-fuchsia-300 font-bold">L特性：</span>
                    {codexSp.traitsL.map((t) => TRAITS[t].name).join(' / ')}
                  </div>
                </div>
                {onPreviewSpeciesIn3D && (
                  <button
                    onClick={() => {
                      sfx.confirm();
                      onPreviewSpeciesIn3D(codexSp.id);
                      onClose();
                    }}
                    className="dq-btn w-full py-2 text-xs font-black text-amber-300 mt-auto"
                  >
                    🎥 3Dステージに投影してじっくり見る
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'rewards' && (
            <div className="space-y-3">
              <div className="font-black text-amber-300 text-sm">🏆 初回連勝報酬モンスター</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MILESTONE_REWARDS.map((rw) => {
                  const unlocked = meta.unlockedRewardSpecies.includes(rw.speciesId);
                  return (
                    <div
                      key={rw.wins}
                      className={`p-2.5 rounded-xl border flex items-center gap-3 ${
                        unlocked
                          ? 'bg-amber-500/15 border-amber-400 text-white'
                          : 'bg-slate-900/80 border-slate-800 text-slate-400'
                      }`}
                    >
                      <MonsterPortrait speciesId={rw.speciesId} dimmed={!unlocked} className="w-12 h-12" />
                      <div className="flex-1">
                        <div className="font-black text-xs text-amber-300">{rw.wins}連勝報酬</div>
                        <div className="font-bold text-sm">{rw.label}</div>
                      </div>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded bg-slate-950">
                        {unlocked ? '★獲得済' : '未達成'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="bg-slate-900/85 p-3 rounded-xl border border-slate-700 space-y-1.5 text-[11px] text-slate-300 leading-relaxed">
                <div className="font-black text-sky-300 text-xs">📘 真モンスターマスターへの道・鉄則ガイド</div>
                <div>・<strong>初戦12体選抜：</strong>全体攻撃（ジオクエイク・火の息）と回復（ヒール）を優先し、出撃前にSPを振って特技を覚えさせる。</div>
                <div>・<strong>倒した相手と配合：</strong>勝った直後の敵を親素材にでき、子は<strong>両親の高い方のレベル</strong>と<strong>合計SPの半分</strong>を継承！</div>
                <div>・<strong>持ち越し8枠制限：</strong>次戦に連れていけるのはメイン4枠＋控え4枠のみ。一時預かり所は次戦出撃時に消滅する。</div>
                <div>・<strong>終盤ボス攻略：</strong>ショップで「じこぎせいの証（みがわり）」と「剣技の証→居合一閃」を揃えるのが50連勝の王道！</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
