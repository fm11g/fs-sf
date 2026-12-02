'use client';
import { useState } from 'react';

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
        <b>공장 랜딩 슬롯 문구</b>
        <table><tbody>{Object.entries(vals).map(([k, v]) => <tr key={k}><td className="mute">{k}</td><td>{String(v)}</td></tr>)}</tbody></table>
      </div>
    </div>
  );
}

const fillLink = (t: string) => String(t || '').replace(/\{LINK\}/g, '🔗 todaypolicyfund.co.kr/go…');

export function CopyReview({ copy, thumb }: { copy: any; thumb?: string | null }) {
  const y = copy?.youtube || {};
  const ig = copy?.instagram || {};
  return (
    <div className="cprv">
      <div className="cp-card">
        <div className="cp-plat yt">▶ YouTube Shorts</div>
        <div className="cp-thumb">{thumb ? <img src={thumb} alt="" /> : <span>썸네일 (렌더 후)</span>}</div>
        <b className="cp-title">{y.title}</b>
        {!!y.title_options?.length && <div className="cp-alt">다른 제목 후보: {y.title_options.join(' / ')}</div>}
        <div className="cp-sec"><small>설명</small><p>{fillLink(y.description)}</p></div>
        <div className="cp-sec pin"><small>📌 고정 댓글</small><p>{fillLink(y.comment)}</p></div>
        {!!y.tags?.length && <div className="cp-tags">{y.tags.map((t: string) => <span key={t}>#{t.replace(/^#/, '')}</span>)}</div>}
      </div>
      <div className="cp-card">
        <div className="cp-plat ig">◎ Instagram Reels</div>
        <div className="cp-thumb">{thumb ? <img src={thumb} alt="" /> : <span>썸네일 (렌더 후)</span>}</div>
        <div className="cp-sec"><small>캡션</small><p>{fillLink(ig.caption)}</p></div>
        {ig.first_comment && <div className="cp-sec pin"><small>첫 댓글</small><p>{fillLink(ig.first_comment)}</p></div>}
      </div>
    </div>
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

export function PostReview({ post }: { post: any }) {
  if (!post) return null;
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
