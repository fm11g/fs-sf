'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { STATE_KO, STEP_DEFS } from '@/lib/steps';

/** 작업 목록 — 모든 콘텐츠의 작업대로 바로 들어가는 목록 (검색 · 상태 필터) */
const TABS: [string, string][] = [['active', '진행 중'], ['review', '결정 대기'], ['problem', '재작업 · 실패'], ['done', '게시 완료'], ['all', '전체']];

export default function ContentsList() {
  const [items, setItems] = useState<any[] | null>(null);
  const [tab, setTab] = useState('active');
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { api('/api/board').then((d) => setItems(d.items || [])).catch((e) => setErr(e.message)); }, []);

  const stateOf = (c: any) => c.steps?.[c.current_step]?.state || 'pending';
  const done = (c: any) => c.current_step === 'done' || !!c.published_at;
  const list = useMemo(() => (items || []).filter((c) => {
    const st = stateOf(c);
    if (tab === 'active' && done(c)) return false;
    if (tab === 'review' && (done(c) || st !== 'review')) return false;
    if (tab === 'problem' && (done(c) || !['stale', 'rejected', 'failed'].includes(st))) return false;
    if (tab === 'done' && !done(c)) return false;
    const k = q.trim().toLowerCase();
    return !k || `${c.topic || ''} ${c.slug}`.toLowerCase().includes(k);
  }), [items, tab, q]);
  const n = (t: string) => (items || []).filter((c) => {
    const st = stateOf(c);
    return t === 'active' ? !done(c) : t === 'review' ? !done(c) && st === 'review' : t === 'problem' ? !done(c) && ['stale', 'rejected', 'failed'].includes(st) : t === 'done' ? done(c) : true;
  }).length;

  return (
    <>
      <h1>작업 목록</h1>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
          <div className="tabs-pill">
            {TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l} <b>{items ? n(k) : '·'}</b></button>)}
          </div>
          <input placeholder="주제 · 코드 검색" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 200, flex: '0 1 260px' }} />
        </div>
      </div>
      {err && <div className="card warnline">{err}</div>}
      {!items && !err && <p className="mute">불러오는 중…</p>}
      {items && !list.length && <p className="mute">해당하는 작업이 없습니다.</p>}
      <div className="wl">
        {list.map((c) => {
          const st = stateOf(c);
          const d = STEP_DEFS.find((x) => x.key === c.current_step);
          const idx = done(c) ? STEP_DEFS.length : STEP_DEFS.findIndex((x) => x.key === c.current_step);
          return (
            <Link key={c.id} href={`/admin/contents/${c.id}`} className="wl-row">
              <div className="wl-main">
                <b>{c.topic || '(주제 미정)'}</b>
                <span className="mute">{c.slug} · {new Date(c.created_at).toLocaleDateString('ko-KR')}</span>
              </div>
              <div className="wl-steps" title="단계 진행">
                {STEP_DEFS.map((x, i) => <span key={x.key} className={`dot ${c.steps?.[x.key]?.state || (i < idx ? 'approved' : 'pending')}`} title={`${x.no} ${x.label} · ${STATE_KO[c.steps?.[x.key]?.state || 'pending']}`} />)}
              </div>
              <div className="wl-cur">
                {done(c) ? <span className="pill">{c.published_at ? '게시 완료' : '완료'}</span>
                  : <><span className={`dot ${st}`} /> {d ? `${d.no} ${d.label}` : '-'} <span className="mute">· {STATE_KO[st] || st}</span></>}
              </div>
              <span className="wl-go">작업대 →</span>
            </Link>
          );
        })}
      </div>
    </>
  );
}
