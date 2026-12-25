'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { can } from '@/lib/perms';
import { useMe } from '../MeContext';
import MediaPicker from './MediaPicker';

const AD_STATUS: Record<string, [string, string]> = { draft: ['편집 중', 'pending'], queued: ['렌더 대기', 'running'], rendering: ['만드는 중', 'running'], done: ['완성', 'approved'], failed: ['실패', 'failed'] };

export default function AdsPage() {
  const me = useMe(), work = can(me, 'ads', 'work'), router = useRouter();
  const [items, setItems] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'list' | 'lib'>('list');
  const load = () => api('/api/ads').then((r) => { setItems(r.items); setErr(''); }).catch((e) => { setErr(e.message); setItems((x) => x || []); });
  useEffect(() => { load(); }, []);
  const active = items?.some((a) => ['queued', 'rendering'].includes(a.status) || a.variants_state === 'running');
  useEffect(() => { if (!active) return; const t = setInterval(load, 6000); return () => clearInterval(t); }, [active]);
  const act = async (body: any, open = false) => { setBusy(true); try { const r = await api('/api/ads', body); if (open) router.push(`/admin/ads/${r.id}`); else await load(); } catch (e: any) { setErr(e.message); } setBusy(false); };
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
        <h1 style={{ margin: 0 }}>광고 제작</h1>
        {work && <button className="acc" disabled={busy} onClick={() => act({ action: 'create', name: `광고 ${new Date().toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })}` }, true)}>새 광고 만들기</button>}
      </div>
      {err && <div className="card bad" style={{ whiteSpace: 'pre-line' }}>{err}</div>}
      <div className="tabs"><button className={tab === 'list' ? 'on' : ''} onClick={() => setTab('list')}>광고</button><button className={tab === 'lib' ? 'on' : ''} onClick={() => setTab('lib')}>보관함</button></div>
      {tab === 'lib' ? <MediaPicker kinds={['video', 'image', 'audio']} mayWork={work} /> : !items ? <p className="mute">불러오는 중…</p> : !items.length ? (
        <div className="card"><b>아직 만든 광고가 없습니다</b><p className="mute">새 광고를 누르면 연 매출 4억 정책자금 틀이 들어 있는 상태로 시작합니다. 영상이 완성되면 세부 타겟별 5가지 버전이 이어서 만들어집니다.</p></div>
      ) : (
        <div className="ads-grid">
          {items.map((a) => { const [l, c] = AD_STATUS[a.status] || [a.status, '']; return (
            <div key={a.id} className="card ads-card">
              <Link href={`/admin/ads/${a.id}`}>{a.thumb_url ? <img src={a.thumb_url} alt="" /> : <span className="ads-ph">미완성</span>}<b>{a.name}</b></Link>
              <div className="row"><span className={`tag ${c}`}>{l}{a.status === 'rendering' ? ` ${a.progress?.pct || 0}%` : ''}</span>{a.versions > 0 && <span className="tag">버전 {a.versions_done}/{a.versions} 완성</span>}{a.variants_state === 'running' && <span className="tag running">5버전 쓰는 중</span>}</div>
              {work && <div className="row"><button disabled={busy} onClick={() => act({ action: 'duplicate', id: a.id }, true)}>복제</button><button disabled={busy} onClick={() => confirm(`"${a.name}"과 버전 ${a.versions}개를 모두 지울까요? 되돌릴 수 없습니다.`) && act({ action: 'delete', id: a.id })}>삭제</button></div>}
            </div>); })}
        </div>
      )}
      <style>{`
        #tpf-admin .ads-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px}
        #tpf-admin .ads-card{display:grid;gap:8px;margin:0;padding:12px;align-content:start}
        #tpf-admin .ads-card a{color:inherit;text-decoration:none;display:grid;gap:8px}
        #tpf-admin .ads-card img,#tpf-admin .ads-ph{width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:8px;background:#0b1b3f;color:#c9d5f5;display:grid;place-items:center}
      `}</style>
    </>
  );
}
