'use client';
import { useEffect, useState } from 'react';

/**
 * 단계별 '최종 형태' 검토 화면 — JSON 대신 실제로 보일 모습으로.
 *  ReviewBar: 맨 위 한 줄 판정 (규칙 검사 · AI 검수 점수 · 확인할 것 체크)
 *  LandingReview: 홈페이지 오늘의 랜딩처럼 / CopyReview: 유튜브 · 인스타 화면처럼 / PostReview: 정보글 페이지처럼
 */

const LOOK: Record<string, string[]> = {
  research: ['공고가 지금 접수 중이거나 곧 열리는가 (마감일 확인)', '숫자(한도 · 금리 · 대상)에 출처 링크가 있는가', '9장면 재료 빈 칸이 공고에 정말 없는 내용인가'],
  plan: ['1장면만 보고 누구에게 · 얼마나 좋은지 알 수 있는가', '9장면 순서 · 장면별 화면 글이 자연스러운가', '후기 장면이 실제 사례 · 기관 인용인가'],
  script: ['소리 내어 읽었을 때 뉴스 브리핑처럼 들리는가', '숫자 · 날짜가 조사와 같은가', '자막이 장면마다 한 줄로 짧은가'],
  landing: ['영상에서 본 공고와 랜딩 제목이 이어지는가', '신청 버튼 문구가 무엇을 얻는지 말하는가', '마감 문구가 공고 마감일과 같은가'],
  design: ['장면마다 글자가 화면 밖으로 나가거나 겹치지 않는가', '강조 숫자(노란색)가 맞는 단어인가', '엔딩 카드에 사이트 주소가 맞게 나오는가'],
  copy: ['제목만 보고 무슨 공고인지 아는가', '고정 댓글에 링크가 있는가', '해시태그가 과하지 않은가'],
  post: ['제목 · 요약이 검색할 말과 맞는가', '목차 · FAQ 가 있는가', '출처 링크 · 신청 링크가 있는가'],
};

export function ReviewBar({ step, row }: { step: string; row: any }) {
  const [ok, setOk] = useState<Record<number, boolean>>({});
  const checks: any[] = row?.checks || [];
  const err = checks.filter((k) => k.level === 'error').length;
  const warn = checks.filter((k) => k.level === 'warn').length;
  const ai = row?.ai_review;
  const look = LOOK[step] || [];
  const verdict = err ? { cls: 'bad', t: `규칙 오류 ${err}개 — 고쳐야 함` } : ai && ai.verdict !== 'pass' ? { cls: 'warn', t: 'AI 검수: 수정 권장' } : warn ? { cls: 'warn', t: `확인할 경고 ${warn}개` } : { cls: 'ok', t: '규칙 통과' };
  return (
    <div className="rvb">
      <div className={`rvb-v ${verdict.cls}`}>{verdict.cls === 'ok' ? '✓' : verdict.cls === 'bad' ? '✕' : '!'} {verdict.t}</div>
      {ai && <div className="rvb-s"><b>{ai.score}</b><small>AI 점수</small></div>}
      <div className="rvb-s"><b>{checks.filter((k) => k.level === 'ok').length}/{checks.length || 0}</b><small>규칙 통과</small></div>
      {look.length > 0 && (
        <div className="rvb-look">
          <small>눈으로 확인할 것</small>
          {look.map((t, i) => (
            <label key={i} className={ok[i] ? 'done' : ''}><input type="checkbox" checked={!!ok[i]} onChange={(e) => setOk({ ...ok, [i]: e.target.checked })} /> {t}</label>
          ))}
        </div>
      )}
    </div>
  );
}

/** 랜딩 설계 시트 23항목 (9블록) */
export function SheetTable({ sh }: { sh: any }) {
  if (!sh) return <p className="mute">랜딩 설계 시트 없음 — 랜딩 단계를 다시 만들면 23항목 시트가 생깁니다.</p>;
  const j = (v: any) => (Array.isArray(v) ? v.filter(Boolean).join(' / ') : String(v || ''));
  const p = sh.persona || {}, o = sh.offer || {}, ps = sh.positioning || {}, ct = sh.content || {};
  const rows: [string, string, string, boolean?][] = [
    ['1 상품명', '① 명칭', sh.product],
    ['2 이상적인 고객', '② 고객상', sh.ideal],
    ['3 지금 상정하는 고객', '③ 신규/기존', p.stage, true], ['', '④ 연령대', p.age, true], ['', '⑤ 성별', p.gender, true],
    ['', '⑥ 문제 · 갈망 · 고통', j(p.pains)], ['', '⑦ 현상 유지 편향', p.status_quo],
    ['4 오퍼', '⑧ 가격', o.price], ['', '⑨ 특전', j(o.bonus)], ['', '⑩ 보증(리스크 제거)', o.guarantee], ['', '⑪ 한정 조건', o.limit], ['', '⑫ 마감 기한', o.deadline], ['', '⑬ CTA', o.cta],
    ['5 포지셔닝', '⑭ 고객의 목소리', j(ps.voice)], ['', '⑮ USP', j(ps.usp)],
    ['6 상품 내용', '⑯ 프런트/백엔드', ct.tier, true], ['', '⑰ 한마디로', ct.oneliner], ['', '⑱ 구체적 내용 · 사용법', [j(ct.details), j(ct.how_to)].filter(Boolean).join(' ▸ ')], ['', '⑲ 전문성 · 신뢰', ct.provider], ['', '⑳ 증거', j(ct.evidence)],
    ['7 베네핏', '㉑ 핵심 혜택 3', j(sh.benefits)],
    ['8 고객의 망설임', '㉒ 선입견 · 의심', (sh.objections || []).map((x: any) => `${x.q} → ${x.a}`).join(' / ')],
    ['9 정리', '㉓ 누가 · 무엇을 · 어떻게', sh.summary],
  ];
  return (
    <table className="sheet"><tbody>{rows.map(([g, k, v, inner], i) => (
      <tr key={i} className={g ? 'g' : ''}><th>{g}</th><td className="mute">{k}{inner ? ' (화면 X)' : ''}</td><td className={v ? '' : 'bad'}>{v || '(비어 있음)'}</td></tr>
    ))}</tbody></table>
  );
}

export function LandingReview({ variant, c }: { variant: any; c: any }) {
  const site = variant?.site || {};
  const vals = variant?.values || {};
  const p = c.research?.program || {};
  if (!variant) return null;
  return (
    <div className="lrv">
      <div className="lrv-phone">
        <div className="lrv-top">{site.badge || [p.agency, p.name].filter(Boolean).join(' · ')}</div>
        {site.deadline_label && <div className="lrv-dl">⏰ {site.deadline_label}</div>}
        <h3>{site.headline || vals.hero_hook || c.plan?.chosen_hook || '(제목 없음)'}</h3>
        <p className="lrv-sub">{site.sub || vals.hero_q}</p>
        {!!site.points?.length && <ul className="lrv-pts">{site.points.map((x: string, i: number) => <li key={i}>✓ {x}</li>)}</ul>}
        <div className="lrv-form">
          <b>{site.form_title || '무료 자금 진단 신청'}</b>
          <div className="lrv-in">회사명 · 연락처 · 연매출 …</div>
          <div className="lrv-btn">{site.cta || '내 조건 무료 확인'}</div>
          <small>{site.disclaimer || '승인 여부와 한도는 기관 심사로 결정됩니다.'}</small>
        </div>
        {!!site.steps?.length && <ol className="lrv-steps">{site.steps.map((x: string, i: number) => <li key={i}>{x}</li>)}</ol>}
        {!!site.faq?.length && <div className="lrv-faq">{site.faq.map((f: any, i: number) => <details key={i}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div>}
      </div>
      <div className="lrv-side">
        <b>랜딩 설계 시트 (23항목 → 홈페이지 랜딩 9블록)</b>
        <SheetTable sh={site.sheet} />
        <b>공장 랜딩 슬롯 문구</b>
        <table><tbody>{Object.entries(vals).map(([k, v]) => <tr key={k}><td className="mute">{k}</td><td>{String(v)}</td></tr>)}</tbody></table>
      </div>
    </div>
  );
}

const fillLink = (t: string) => String(t || '').replace(/\{LINK\}/g, '🔗 todaypolicyfund.co.kr/go…');

const len = (t: string) => [...String(t || '')].length;
const short = (u: string) => String(u || '').replace(/^https?:\/\//, '').replace(/&utm_[^&]+/g, '').slice(0, 70);

/** 링크 줄: 실제 주소를 짧게 보여 주고 눌러서 확인 */
function LinkRows({ links }: { links?: any }) {
  if (!links) return null;
  const rows: [string, string][] = [['✅ 내 조건 확인 (오늘의 랜딩)', links.landing], ['📖 자세한 정리 (정보글)', links.post]];
  return (
    <div className="cp-links">
      {rows.filter(([, u]) => u).map(([k, u]) => (
        <a key={k} href={u} target="_blank" rel="noreferrer"><b>{k}</b><span>{short(u)}</span></a>
      ))}
      <small className="mute">마감 전에는 랜딩, 마감 뒤에는 자동으로 정보글로 연결 · 링크마다 유입 자리(설명 · 댓글 · 캡션)가 따로 집계</small>
    </div>
  );
}

const BTR_NAMES: Record<string, string> = { B: '혜택', T: '신뢰', R: '긴급', N: '숫자', U: '독자성', Tr: '화제', Su: '의외', St: '스토리' };
const PAT_NAMES: Record<string, string> = { how: '방법', question: '질문', problem: '문제 제기', secret: '비결', target: '대상 지정', if: '가정', invite: '권유', news: '소식', contrast: '대비', offer: '조건', this: '지시어', story: '스토리', dont: '경고', only: '차별화', unique: '유니크' };
/** 카피 설계: PMM 한 줄 + 훅 후보(8요소 점수) */
export function CraftPanel({ pmm, hooks, chosen }: { pmm?: string; hooks?: any[]; chosen?: string }) {
  if (!pmm && !hooks?.length) return null;
  const tot = (sc: any) => Object.keys(BTR_NAMES).reduce((n, k) => n + Math.max(0, Math.min(5, Number(sc?.[k]) || 0)), 0);
  const list = (hooks || []).filter((h) => h?.text).map((h) => ({ ...h, total: h.total ?? tot(h.score) })).sort((a, b) => b.total - a.total);
  return (
    <details className="craft" open>
      <summary><b>카피 설계</b> <span className="mute">— 한 메시지(PMM) · 첫 줄 후보와 8요소 점수</span></summary>
      {pmm && <p className="craft-pmm"><small>PMM</small> {pmm}</p>}
      {!!list.length && <table className="craft-hooks"><tbody>{list.map((h, i) => (
        <tr key={i} className={chosen && h.text.trim() === chosen.trim() ? 'on' : ''}>
          <td className="mute">{PAT_NAMES[h.pattern] || h.pattern || h.type || ''}</td>
          <td>{h.text}</td>
          <td className="mute" title={Object.entries(h.score || {}).map(([k, v]) => `${BTR_NAMES[k] || k} ${v}`).join(' · ')}>
            {Object.entries(h.score || {}).filter(([, v]) => Number(v) >= 4).map(([k]) => BTR_NAMES[k] || k).join('·') || '-'}
          </td>
          <td><b>{h.total}</b><small className="mute">/40</small></td>
        </tr>))}</tbody></table>}
    </details>
  );
}

export function CopyReview({ copy, thumb }: { copy: any; thumb?: string | null }) {
  const y = copy?.youtube || {};
  const ig = copy?.instagram || {};
  const S = ({ t }: { t: string }) => (
    <div className="cp-short"><small>짧은 문구 <b className={len(t) > 50 ? 'bad' : ''}>{len(t)}/50자</b></small><p>{t || <span className="mute">(없음)</span>}</p></div>
  );
  return (
    <>
    <CraftPanel pmm={copy?.pmm} hooks={copy?.hook_candidates} chosen={y.short} />
    <div className="cprv">
      <div className="cp-card">
        <div className="cp-plat yt">▶ YouTube Shorts</div>
        <div className="cp-thumb">{thumb ? <img src={thumb} alt="" /> : <span>썸네일 (렌더 후)</span>}</div>
        <b className="cp-title">{y.title}</b>
        {!!y.title_options?.length && <div className="cp-alt">다른 제목 후보: {y.title_options.join(' / ')}</div>}
        <S t={y.short} />
        <LinkRows links={y.links} />
        <div className="cp-sec pin"><small>📌 고정 댓글 (이대로 올라감)</small><p>{fillLink(y.comment)}</p></div>
        <details><summary className="mute">설명란 전체 보기</summary><p className="cp-pre">{fillLink(y.description)}</p></details>
        {!!y.tags?.length && <div className="cp-tags">{y.tags.map((t: string) => <span key={t}>#{t.replace(/^#/, '')}</span>)}</div>}
      </div>
      <div className="cp-card">
        <div className="cp-plat ig">◎ Instagram Reels</div>
        <div className="cp-thumb">{thumb ? <img src={thumb} alt="" /> : <span>썸네일 (렌더 후)</span>}</div>
        <S t={ig.short} />
        <LinkRows links={ig.links} />
        <div className="cp-sec"><small>캡션 (링크 없음 · 이대로 올라감)</small><p>{fillLink(ig.caption)}</p></div>
        {ig.first_comment && <div className="cp-sec pin"><small>💬 첫 댓글 (짧은 링크 · 게시 직후 자동 등록)</small><p>{fillLink(ig.first_comment)}</p></div>}
        {ig.profile_link && <div className="cp-alt">프로필 고정 링크(항상 최신 숏폼): {short(ig.profile_link)}</div>}
      </div>
    </div>
    </>
  );
}

/** 아주 간단한 마크다운 → HTML (검토용 미리보기) */
function md(src: string) {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  const out: string[] = [];
  let list: string | null = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const line of String(src || '').split('\n')) {
    const h = line.match(/^(#{1,4})\s+(.+)/);
    const li = line.match(/^\s*[-*]\s+(.+)/);
    const ol = line.match(/^\s*\d+[.)]\s+(.+)/);
    if (h) { close(); out.push(`<h${Math.min(4, h[1].length + 1)}>${inline(h[2])}</h${Math.min(4, h[1].length + 1)}>`); }
    else if (li) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(li[1])}</li>`); }
    else if (ol) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(ol[1])}</li>`); }
    else if (line.trim().startsWith('|')) { close(); out.push(`<p class="tbl">${inline(line)}</p>`); }
    else if (line.trim()) { close(); out.push(`<p>${inline(line)}</p>`); }
    else close();
  }
  close();
  return out.join('');
}

/** 홈페이지에 발행될 모습 그대로 — 사이트 관리자가 실제 발행과 같은 틀(사이트 메뉴 · 글 디자인 · 신청폼 · 푸터)로 그린 페이지 */
export function SitePreview({ contentId, stamp }: { contentId: string; stamp?: string }) {
  const [d, setD] = useState<{ html: string; thumb: string | null; category?: string; photo?: any; ai?: any; image_prompt?: string; note?: string | null } | null>(null);
  const [prompt, setPrompt] = useState('');
  const [prov, setProv] = useState<'' | 'gemini' | 'openai'>('');
  const [gen, setGen] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [dev, setDev] = useState<'mobile' | 'pc'>('mobile');
  const load = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/site', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'preview', contentId }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) throw new Error(j.error || `실패 ${r.status}`);
      setD(j);
      setPrompt(j.image_prompt || '');
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  /** 대표 이미지 다시 만들기 (장면 묘사를 고치면 그 문장으로) → 저장 → 미리보기 다시 */
  const regen = async () => {
    setGen('AI 가 그리는 중… (10~60초)');
    const r = await fetch('/api/site', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'image', contentId, prompt: prompt.trim() || undefined, provider: prov || undefined }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) { setGen(`실패: ${j.error || r.status}`); return; }
    setGen(''); await load();
  };
  useEffect(() => { load(); }, [contentId, stamp]);
  return (
    <div className="sprv">
      <div className="sprv-h">
        <b>🌐 홈페이지에 이렇게 발행됩니다</b>
        <span className="mute">todaypolicyfund.co.kr 정책자금 소식 · 실제 사이트 디자인 그대로</span>
        <span className="sprv-dev">
          <button className={dev === 'mobile' ? 'pri' : ''} onClick={() => setDev('mobile')}>모바일</button>
          <button className={dev === 'pc' ? 'pri' : ''} onClick={() => setDev('pc')}>PC</button>
          <button onClick={load} disabled={busy}>{busy ? '그리는 중…' : '↻ 다시 그리기'}</button>
        </span>
      </div>
      {err && <p className="bad" style={{ margin: '6px 0' }}>⚠ 사이트 디자인 미리보기를 못 불러왔습니다 — {err}{/연동 미설정|401|404/.test(err) ? ' · [설정 > 홈페이지 연동]과 [연결·키] TPF_ADMIN_KEY 를 확인하세요. 아래 간단 보기로 내용은 확인할 수 있습니다.' : ''}</p>}
      {d && (
        <div className="sprv-body">
          <div className={`sprv-stage ${dev}`}>
            <iframe title="홈페이지 미리보기" srcDoc={d.html} sandbox="allow-scripts allow-same-origin" />
          </div>
          <aside className="sprv-side">
            <small>목록 카드 · 메인 소식 · 카톡 공유 대표 이미지</small>
            {d.thumb ? <img src={d.thumb} alt="대표 이미지" /> : <div className="sprv-nothumb">대표 이미지 없음 → 브랜드 카드</div>}
            {d.photo && !d.ai && <p className="mute" style={{ fontSize: 12, margin: '4px 0 0' }}>사진: {d.photo.name} · {d.photo.source}</p>}
            {d.note && <p className="warn" style={{ fontSize: 12, margin: '4px 0 0' }}>⚠ {d.note}</p>}
            <div className="aiimg">
              <small>🎨 AI 원본 그림 {d.ai ? `· ${d.ai.provider === 'openai' ? 'ChatGPT' : 'Nano Banana'} ${d.ai.model}` : ''}</small>
              {d.ai?.url ? <img src={d.ai.url} alt="AI 대표 이미지 원본" /> : <span className="mute" style={{ fontSize: 12 }}>아직 없음 — 설정에서 무료 사진/브랜드 카드를 골랐거나 키가 없습니다</span>}
              <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="장면 묘사 (영문 권장 · 비우면 정보글 단계가 쓴 묘사)" />
              <div className="row" style={{ gap: 6 }}>
                <select value={prov} onChange={(e) => setProv(e.target.value as any)}>
                  <option value="">설정대로</option><option value="gemini">Nano Banana</option><option value="openai">ChatGPT</option>
                </select>
                <button className="pri" onClick={regen} disabled={!!gen && !gen.startsWith('실패')}>{d.ai ? '↻ 다시 만들기' : '🎨 만들기'}</button>
              </div>
              {gen && <span className={gen.startsWith('실패') ? 'bad' : 'mute'} style={{ fontSize: 12 }}>{gen}</span>}
              <span className="mute" style={{ fontSize: 11 }}>한 번 만든 그림은 기억해서 발행 때 그대로 씁니다 (다시 만들 때만 비용)</span>
            </div>
            {d.category && <p className="mute" style={{ fontSize: 12, margin: '2px 0 0' }}>분류: {d.category}</p>}
          </aside>
        </div>
      )}
      {!d && !err && <p className="mute">사이트 디자인으로 그리는 중… (대표 이미지 AI 생성 포함 첫 회 10~60초)</p>}
    </div>
  );
}

export function PostReview({ post, contentId, stamp }: { post: any; contentId?: string; stamp?: string }) {
  const [view, setView] = useState<'site' | 'simple'>(contentId ? 'site' : 'simple');
  if (!post) return null;
  if (contentId) return (
    <div>
      <div className="tabs-pill" style={{ marginBottom: 10 }}>
        <button className={view === 'site' ? 'on' : ''} onClick={() => setView('site')}>사이트 디자인 그대로</button>
        <button className={view === 'simple' ? 'on' : ''} onClick={() => setView('simple')}>간단 보기 · 검색 결과</button>
      </div>
      {view === 'site' ? <SitePreview contentId={contentId} stamp={stamp} /> : <PostReview post={post} />}
    </div>
  );
  const toc = String(post.body_markdown || '').split('\n').filter((l) => /^##\s/.test(l)).map((l) => l.replace(/^##\s+/, '').replace(/^\d+[.)]\s*/, ''));
  const chars = String(post.body_markdown || '').replace(/\s/g, '').length;
  return (
    <div className="psrv">
      <div className="ps-serp">
        <small>검색 결과에 이렇게 보임</small>
        <div className="ps-url">todaypolicyfund.co.kr › 정책자금 소식</div>
        <div className="ps-t">{post.title}</div>
        <div className="ps-d">{post.meta_description}</div>
        <div className="ps-k">{(post.keywords || []).map((k: string) => <span key={k}>{k}</span>)} <span className="mute">· {post.category} · 본문 {chars.toLocaleString()}자</span></div>
      </div>
      <article className="ps-art">
        <span className="ps-cat">{post.category}</span>
        <h2>{post.title}</h2>
        {toc.length > 0 && <div className="ps-toc"><b>목차</b><ol>{toc.map((t, i) => <li key={i}>{t}</li>)}</ol></div>}
        <div className="ps-body" dangerouslySetInnerHTML={{ __html: md(String(post.body_markdown || '').replace(/^\s*#\s+.+\n?/, '')) }} />
        {!!post.faq?.length && <div className="ps-faq"><h3>자주 묻는 질문</h3>{post.faq.map((f: any, i: number) => <details key={i} open={i === 0}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div>}
      </article>
    </div>
  );
}
