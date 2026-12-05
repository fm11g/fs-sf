'use client';
import { useEffect, useState } from 'react';
import { slugsOf, toSlug } from '@/lib/site-slug';
import { diagnose, type Diag } from '@/lib/site-errors';
import { CheckList, CodeGuide, DiagBox, type CheckRow } from '../../SiteDiag';


const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

/**
 * 작업 화면 › 🌐 홈페이지 게시 (07 정보글 · 04 랜딩 단계)
 *  - 지금 상태: 정책자금 정보 글 · 오늘의 랜딩 (주소 · 시각)
 *  - [게시] 버튼 · 실패하면 이유와 고칠 곳
 *  - [연결 점검] 공장 설정 → 관리자 → GitHub 쓰기 → Pages 까지 한 줄씩
 */
export default function SitePublish({ c, step, gate, site, onDone }: { c: any; step: 'post' | 'landing'; gate: boolean; site?: { url: string; slug_mode: 'number' | 'ai' | 'code'; lp_suffix: string }; onDone: () => void }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string; diag?: Diag; warn?: string[] } | null>(null);
  const [checks, setChecks] = useState<{ ok: boolean; checks: CheckRow[]; repo?: string } | null>(null);
  const sp = c.site_post;
  const sl = c.site_landing;
  const cfg = { tpf_slug_mode: site?.slug_mode, tpf_lp_suffix: site?.lp_suffix } as any;
  const cur = slugsOf(c, cfg);
  const [ps, setPs] = useState(c.post?.site_slug || '');
  const [ls, setLs] = useState(c.post?.site_lp_slug || '');
  useEffect(() => { setPs(c.post?.site_slug || ''); setLs(c.post?.site_lp_slug || ''); }, [c.post?.site_slug, c.post?.site_lp_slug]);
  const base = site?.url || 'https://홈페이지';
  const preview = slugsOf({ post: { ...c.post, site_slug: toSlug(ps) || undefined, site_lp_slug: toSlug(ls) || undefined } }, cfg);
  const dirty = (c.post?.site_slug || '') !== ps.trim() || (c.post?.site_lp_slug || '') !== ls.trim();
  const saveSlugs = async () => {
    setBusy('slugs'); setMsg(null);
    const { r, j } = await post({ action: 'slugs', contentId: c.id, post: ps, lp: ls });
    setBusy('');
    if (!r.ok) { setMsg({ ok: false, t: j.error || '저장 실패' }); return; }
    setMsg({ ok: true, t: `주소 저장 — 정보글 /${j.slugs.post || (j.slugs.numbered ? 'info-번호' : 'notice-번호')}.html · 랜딩 /${j.slugs.lp ? j.slugs.lp + '.html' : j.slugs.numbered ? 'landing-번호.html' : 'today.html?c=코드'} (다음 게시부터 적용${sp?.url ? ' · [다시 게시]를 누르세요' : ''})` });
    onDone();
  };

  const post = async (body: any) => {
    const r = await fetch('/api/site', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { r, j: await r.json().catch(() => ({})) };
  };
  const publish = async (what: 'post' | 'landing', force = false) => {
    setBusy(what); setMsg(null);
    const { r, j } = await post({ action: 'publish', contentId: c.id, what, force });
    setBusy('');
    if (!r.ok) { setMsg({ ok: false, t: j.error || `실패 (${r.status})`, diag: j.diag || diagnose(j.error || `${r.status}`) }); return; }
    const t = what === 'landing'
      ? `오늘의 랜딩 게시 완료 · ${j.landing?.url || ''}`
      : `정책자금 정보 ${j.post?.skipped ? '— 이미 있는 글 유지 (관리자 수정분 보호)' : j.post?.updated ? '글 갱신' : '글 게시'} 완료 · ${j.post?.url || ''}`;
    setMsg({ ok: true, t, warn: j.warnings });
    onDone();
  };
  const check = async () => {
    setBusy('check'); setChecks(null);
    const { j } = await post({ action: 'check' });
    setBusy('');
    setChecks(j.checks ? j : { ok: false, checks: [{ key: 'x', label: '점검 실행', ok: false, msg: j.error || '실패', ...(() => { const d = diagnose(j.error || ''); return { code: d.code, title: d.title, steps: d.steps }; })() }] });
  };

  return (
    <div className="spub">
      <div className="spub-h">
        <b>🌐 홈페이지 게시</b>
        {gate && step === 'post' && <span className="spub-gate">이 단계는 「정책자금 정보」에 게시되어야 승인 → 다음 단계</span>}
        {gate && step === 'landing' && <span className="spub-gate soft">승인하면 오늘의 랜딩도 자동 게시</span>}
        {!gate && <span className="mute">연동이 꺼져 있거나 미설정 — 게시 없이 승인됩니다 · <button className="linkish" onClick={check}>왜 안 되는지 점검</button></span>}
      </div>

      {c.post && (
        <div className="spub-slug">
          <b>세부 주소</b>
          <label>
            <span>정보글</span>
            <code>{base}/</code>
            <input value={ps} placeholder={cur.numbered ? (sp?.slug && /^info-\d+$/.test(sp.slug) ? `${sp.slug} (자동 번호)` : 'info-번호 (자동)') : cur.auto && cur.post ? `${cur.post} (AI)` : site?.slug_mode === 'code' ? 'notice-번호 (자동)' : '영문 주소'} onChange={(e) => setPs(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-'))} />
            <code>.html</code>
          </label>
          <label>
            <span>랜딩</span>
            <code>{base}/</code>
            <input value={ls} placeholder={cur.numbered && !toSlug(ls) ? (sl?.path && /^landing-\d+$/.test(sl.path) ? `${sl.path} (자동 번호)` : 'landing-번호 (자동)') : preview.lp ? `${preview.lp} (자동)` : 'today.html?c=코드 (자동)'} onChange={(e) => setLs(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-'))} />
            <code>.html</code>
          </label>
          <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <button disabled={!!busy || !dirty} onClick={saveSlugs}>{busy === 'slugs' ? '저장 중…' : '주소 저장'}</button>
            <span className="mute" style={{ fontSize: 12 }}>{cur.numbered ? '비우면 번호 주소(info-8 · landing-8, 같은 숏폼은 같은 번호)' : '비우면 AI 가 주제로 만든 주소'} · 직접 쓰면 영문 소문자·숫자·하이픈 · 바꾸면 예전 주소는 새 주소로 자동 이동</span>
          </div>
        </div>
      )}

      <div className="spub-rows">
        <div className={`spub-row ${sp?.url ? 'on' : ''}`}>
          <span className="dot" />
          <div>
            <b>정책자금 정보 글</b>
            {sp?.url ? <p><a href={sp.url} target="_blank" rel="noreferrer">{sp.url.replace(/^https?:\/\//, '')} ↗</a> <span className="mute">· {when(sp.at)}{sp.skipped ? ' · 기존 글 유지' : ''}</span></p> : <p className="mute">아직 게시 안 됨</p>}
            {sp?.commit && <p className="mute" style={{ fontSize: 11 }}>커밋 <a href={typeof sp.commit === 'string' ? sp.commit : '#'} target="_blank" rel="noreferrer">GitHub ↗</a> · 홈페이지 반영까지 1~2분 (GitHub Pages)</p>}
          </div>
          {step === 'post' && (
            <div className="spub-btns">
              <button className="pri" disabled={!!busy || !c.post} onClick={() => publish('post')}>{busy === 'post' ? '게시 중… (이미지 생성 포함 최대 1분)' : sp?.url ? '다시 게시' : '정보글 게시'}</button>
              {sp?.url && <button disabled={!!busy} title="관리자에서 고친 내용을 공장 내용으로 덮어씀" onClick={() => confirm('홈페이지 관리자에서 고친 내용이 공장 정보글로 덮어써집니다. 계속할까요?') && publish('post', true)}>덮어쓰기</button>}
            </div>
          )}
        </div>
        <div className={`spub-row ${sl?.url ? 'on' : ''}`}>
          <span className="dot" />
          <div>
            <b>오늘의 랜딩</b>
            {sl?.url ? <p><a href={sl.url} target="_blank" rel="noreferrer">{sl.url.replace(/^https?:\/\//, '')} ↗</a> <span className="mute">· {when(sl.at)}{sl.deadline ? ` · 마감 ${String(sl.deadline).slice(0, 10)}` : ''}</span></p> : <p className="mute">아직 게시 안 됨{step === 'landing' ? '' : ' (정보글 게시 때 함께)'}</p>}
          </div>
          <div className="spub-btns">
            <button disabled={!!busy} onClick={() => publish('landing')}>{busy === 'landing' ? '게시 중…' : sl?.url ? '랜딩 다시 게시' : '랜딩 게시'}</button>
          </div>
        </div>
      </div>

      {msg && (msg.ok ? (
        <div className="spub-msg ok">
          <p>✓ {msg.t}</p>
          {msg.warn?.map((w, i) => <p key={i} className="warn">⚠ {w}</p>)}
        </div>
      ) : msg.diag ? (
        <DiagBox d={msg.diag} onRetry={check} retryLabel="고친 뒤 연결 점검" />
      ) : (
        <div className="spub-msg bad"><p>✕ {msg.t}</p></div>
      ))}

      <details className="spub-chk" open={!!checks}>
        <summary>연결 점검 <button onClick={(e) => { e.preventDefault(); check(); }} disabled={!!busy}>{busy === 'check' ? '점검 중…' : '점검하기'}</button></summary>
        {checks && <CheckList rows={checks.checks} ok={checks.ok} repo={checks.repo} />}
        <CodeGuide />
      </details>
    </div>
  );
}
