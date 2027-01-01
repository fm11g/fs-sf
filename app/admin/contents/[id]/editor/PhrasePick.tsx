'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { SLOT_LABEL, type Phrase, type Slot } from '@/lib/phrase-core';

/** 편집기: 지난 영상의 최종 문구를 골라 이 칸에 넣기 */
export default function PhrasePick({ slot, kind, beat, not, onPick }: { slot: Slot; kind: string; beat?: string; not: string; onPick: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [d, setD] = useState<Phrase[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(async () => {
      setErr('');
      const get = (b?: string) => api(`/api/phrases?${new URLSearchParams({ slot, kind, size: '20', ...(b ? { beat: b } : {}), ...(q ? { q } : {}) })}`).then((r) => (r.items as Phrase[]).filter((x) => x.ref_id !== not));
      try { let l = await get(beat); if (!l.length && beat) l = await get(); if (live) setD(l); } catch (e: any) { if (live) { setErr(e.message); setD([]); } }
    }, q ? 300 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [open, q, slot, kind, beat, not]);
  return (
    <div className="ph-pick">
      <button type="button" onClick={() => setOpen(!open)}>{open ? '닫기' : `보관함에서 ${SLOT_LABEL[slot]} 고르기`}</button>
      {open && <div className="ph-pop">
        <input placeholder="검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <p className="mute">숫자와 조건은 지난 영상 기준입니다. 넣은 뒤 이번 내용으로 고치세요.</p>
        {err && <p className="err">{err}</p>}
        {!d ? <p className="mute">불러오는 중…</p> : !d.length ? !err && <p className="mute">모은 문구가 없습니다.</p> : d.map((p) => <button type="button" key={p.id} className="ph-o" onClick={() => { onPick(p.text); setOpen(false); }}>{p.text}<small>{p.topic}{p.score != null ? ` · 점수 ${p.score}` : ''}</small></button>)}
      </div>}
    </div>
  );
}
