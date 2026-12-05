'use client';
import { useEffect, useState } from 'react';
import { DEFAULT_WEIGHTS, COMPONENT_KO } from '@/lib/perf';
import ImagePanel from './ImagePanel';
import { CheckList, CodeGuide, DiagBox } from '../SiteDiag';
import { diagnose } from '@/lib/site-errors';
import { SITE_LINK_KEYS, SITE_LINK_LABEL, defaultSiteLink } from '@/lib/site-links';

/** 설정 > 오늘의 정책자금 홈페이지 연동 · 성과 점수 가중치 (DB 최우선) */
export default function SitePanel({ v, setV, onSave }: { v: any; setV: (x: any) => void; onSave: () => void }) {
  const [st, setSt] = useState<any>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => { fetch('/api/site').then((r) => r.json()).then(setSt).catch(() => {}); }, []);
  const w: Record<string, number> = v.perf_weights && v.perf_weights.leads != null ? { ...DEFAULT_WEIGHTS, ...v.perf_weights } : { ...DEFAULT_WEIGHTS };
  const sum = Object.values(w).reduce((a, b) => a + Number(b || 0), 0) || 1;
  const top = Object.entries(w).sort((a, b) => b[1] - a[1])[0]?.[0];
  const [chk, setChk] = useState<any>(null);
  const [chkBusy, setChkBusy] = useState(false);
  /** 연결 점검: 공장 설정 → 관리자 → GitHub → Pages 를 한 줄씩 · 실패 줄은 오류 코드와 해결 순서 */
  const runCheck = async () => {
    setChkBusy(true); setChk(null);
    const r = await fetch('/api/site', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'check' }) });
    const j = await r.json().catch(() => ({}));
    setChkBusy(false);
    setChk(j.checks ? j : { err: diagnose(j.error || String(r.status)) });
  };
  const test = async (action: 'test' | 'leads') => {
    setMsg('확인 중…');
    const r = await fetch('/api/site', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) });
    const j = await r.json().catch(() => ({}));
    if (!(r.ok && j.ok)) { const d = diagnose(j.error || j.warning || String(r.status)); setMsg(`실패 [${d.code}] ${d.title} — ${d.steps[0]}`); return; }
    setMsg(r.ok && j.ok ? `연결됨 · 숏폼 코드 ${j.codes}개 신청 집계 · 홈페이지 전체 신청 ${j.total ?? '-'}건 (숏폼 외 ${j.untracked ?? '-'}건)${action === 'leads' ? ` · ${j.updated}개 콘텐츠 갱신` : ''}` : `실패: ${j.error || j.warning || r.status}`);
  };
  const site = String(v.tpf_site_url || '').replace(/\/+$/, '');
  return (
    <div className="card">
      <h2>🏠 오늘의 정책자금 홈페이지 연동 <span className="mute">추적 링크 · 정보글 자동 발행 · 숏폼별 DB 수 → 성과 점수</span></h2>
      <div className="slot"><b>홈페이지 주소</b><input value={v.tpf_site_url || ''} placeholder="https://todaypolicyfund.co.kr" onChange={(e) => setV({ ...v, tpf_site_url: e.target.value.trim() })} /><span className="mute">입력하면 카피 링크가 <code>go.html?c=코드</code> 추적 링크로 바뀝니다</span></div>
      <div className="slot"><b>홈페이지 관리자 주소</b><input value={v.tpf_admin_url || ''} placeholder="https://today-fund-admin.vercel.app" onChange={(e) => setV({ ...v, tpf_admin_url: e.target.value.trim() })} /><span className="mute">연동 키는 [연결·키 &gt; 오늘의 정책자금 사이트]의 TPF_ADMIN_KEY</span></div>
      {SITE_LINK_KEYS.map((k) => (
        <div className="slot" key={k}>
          <b>상단 '{SITE_LINK_LABEL[k]} ↗' 링크</b>
          <input value={v.site_links?.[k] || ''} placeholder={defaultSiteLink(v, k)} onChange={(e) => setV({ ...v, site_links: { ...(v.site_links || {}), [k]: e.target.value.trim() } })} />
          <span className="mute">비우면 기본값 <code>{defaultSiteLink(v, k)}</code> · <a href={v.site_links?.[k] || defaultSiteLink(v, k)} target="_blank" rel="noreferrer">열어 보기 ↗</a></span>
        </div>
      ))}
      <div className="slot"><b>짧은 링크</b><input type="checkbox" checked={v.tpf_short_links !== false} onChange={(e) => setV({ ...v, tpf_short_links: e.target.checked })} style={{ justifySelf: 'start' }} /><span className="mute">채널 카피 링크를 짧게 — 유튜브 {site || '홈페이지'}/y/코드 · 인스타 첫 댓글 {(site || '홈페이지').replace(/^https?:\/\//, '')}/i/코드 (/n 이 붙으면 정보글) · 끄면 예전 go.html?c=… 긴 링크. 홈페이지에 404.html(v37)이 있어야 동작</span></div>
      <div className="slot"><b>세부 주소 방식</b><select value={v.tpf_slug_mode || 'number'} onChange={(e) => setV({ ...v, tpf_slug_mode: e.target.value })}><option value="number">번호 주소 (info-8 · landing-8 · 추천)</option><option value="ai">주제 영문 주소</option><option value="code">예전 방식 (notice-번호 · today.html?c=코드)</option></select><span className="mute">번호: 숏폼마다 같은 번호로 정보글 /info-8.html · 랜딩 /landing-8.html (관리자가 순서대로 매김) · 영문: /smart-factory-loan-2026.html · 작업 화면에서 직접 고칠 수 있음</span></div>
      <div className="slot"><b>랜딩 주소 접미사</b><input value={v.tpf_lp_suffix ?? '-apply'} onChange={(e) => setV({ ...v, tpf_lp_suffix: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /><span className="mute">영문 주소 방식일 때만: 랜딩 = 정보글 주소 + 접미사 (예: /smart-factory-loan-2026-apply.html)</span></div>
      <div className="slot"><b>정보글 승인 = 홈페이지 게시</b><input type="checkbox" checked={v.tpf_post_gate !== false} onChange={(e) => setV({ ...v, tpf_post_gate: e.target.checked })} style={{ justifySelf: 'start' }} /><span className="mute">07 SEO 정보글은 홈페이지 「정책자금 정보」에 실제로 게시돼야 승인(다음 단계) · 04 랜딩 승인 때 오늘의 랜딩도 게시 (추천: 켬)</span></div>
      <div className="slot"><b>업로드되면 정보글 발행</b><input type="checkbox" checked={v.tpf_post_on_publish !== false} onChange={(e) => setV({ ...v, tpf_post_on_publish: e.target.checked })} style={{ justifySelf: 'start' }} /><span className="mute">영상 업로드 후 한 번 더: 아직 안 올라간 글 게시 + 영상 연결 · 숏폼 링크 등록</span></div>
      <div className="slot"><b>공고 변경 확인 (하루)</b><input type="number" min={0} max={10} value={v.program_watch_daily ?? 3} onChange={(e) => setV({ ...v, program_watch_daily: Number(e.target.value) })} /><span className="mute">다룬 공고 중 아직 진행 중인 것을 매일 18시에 몇 개씩 다시 확인 (웹검색 비용 · 0 = 끔) → [공고 변경 확인]</span></div>
      <div className="slot"><b>공장 랜딩 신청 전달</b><input type="checkbox" checked={v.tpf_forward_leads !== false} onChange={(e) => setV({ ...v, tpf_forward_leads: e.target.checked })} style={{ justifySelf: 'start' }} /><span className="mute">공장 /l/ 랜딩 신청도 홈페이지 관리자 상담 목록으로</span></div>
      <p className="mute">
        상태: 링크 {st?.links ? '✅' : '—'} · API {st?.api ? '✅' : '—'} {st?.key ? `(키 ${st.key})` : ''}
        {site && <> · 인스타 프로필 링크(항상 최신 숏폼): <code>{site}/p/today</code></>}
      </p>
      <div className="row" style={{ gap: 8, margin: '6px 0 14px' }}>
        <button className="pri" disabled={chkBusy} onClick={runCheck}>{chkBusy ? '점검 중…' : '연결 점검 (오류 코드 · 해결책)'}</button>
        <button onClick={() => test('test')}>DB 집계 확인</button>
        <button onClick={() => test('leads')}>DB 수 지금 받아오기</button>
        <span className="mute">{msg}</span>
      </div>

      {chk && (chk.err ? <DiagBox d={chk.err} onRetry={runCheck} retryLabel="다시 점검" /> : <div style={{ margin: '0 0 14px' }}><CheckList rows={chk.checks} ok={chk.ok} repo={chk.repo} /></div>)}
      <CodeGuide />

      <ImagePanel v={v} setV={setV} />
      <div className="row" style={{ gap: 8, margin: '10px 0 14px' }}><button className="pri" onClick={onSave}>저장</button></div>

      <h2 style={{ marginTop: 10 }}>📊 성과 점수 가중치 <span className="mute">같은 플랫폼 영상끼리 백분위 → 가중 평균 → ★1~5 · 합계 {Math.round(sum * 100) / 100}</span></h2>
      {Object.keys(DEFAULT_WEIGHTS).map((k) => (
        <div className="slot" key={k}>
          <b>{COMPONENT_KO[k]}{k === 'leads' ? ' (홈페이지 신청 수)' : ''}</b>
          <input type="number" step="0.01" min={0} max={1} value={w[k]} onChange={(e) => setV({ ...v, perf_weights: { ...w, [k]: Number(e.target.value) } })} />
          <span className="mute">{Math.round((w[k] / sum) * 100)}%{k === 'leads' && top !== 'leads' ? ' ⚠ DB 가 가장 큰 비중이 아닙니다' : ''}</span>
        </div>
      ))}
      <p className="mute">기본: DB 40% · 조회 12% · 참여 10% · 공유 10% · 댓글 10% · 구독 10% · 시청유지 5% · 랜딩전환 3%. DB 는 비교 영상 중 신청이 1건 이상 있을 때만 반영됩니다.</p>
      <div className="row" style={{ gap: 8 }}>
        <button className="pri" onClick={onSave}>저장</button>
        <button onClick={() => setV({ ...v, perf_weights: { ...DEFAULT_WEIGHTS } })}>기본값으로</button>
      </div>
    </div>
  );
}
