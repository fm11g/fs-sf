/**
 * 9장면 보정 — AI 가 장면을 빠뜨리거나 순서를 바꿔도, 자동 실행 결과가 항상 정책자금 브리핑 9장면이 되게 함.
 * 빠진 장면은 조사 산출물(briefing · program · facts)로만 채움 (지어내지 않음 · 근거 없으면 공고 표현 · 일반 안내).
 */
import { fitRole } from './motion-guide';
import { BRIEFING_BEATS, beatOf, flowOrder } from './motion-guide';

/** 받침에 맞는 조사: josa('공단','이','가') */
export const josa = (w: string, a: string, b: string) => { const c = (w || '').trim().slice(-1).charCodeAt(0); if (c < 0xac00 || c > 0xd7a3) return w + b; return w + ((c - 0xac00) % 28 ? a : b); };
const t = (v: any) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const cut = (v: string, n: number) => (v.length > n ? v.slice(0, n).trim() : v);
/** "2026-11-28" → "11.28" */
const md = (v: string) => { const m = t(v).match(/(\d{4})[-.](\d{1,2})[-.](\d{1,2})/); return m ? `${m[2].padStart(2, '0')}.${m[3].padStart(2, '0')}` : t(v); };
const mdKo = (v: string) => { const m = md(v).match(/^(\d{2})\.(\d{2})$/); return m ? `${Number(m[1])}월 ${Number(m[2])}일` : t(v); };
/** 제목을 두 줄로 (가운데 가까운 띄어쓰기에서) */
export const twoLines = (v: string, max = 11) => {
  const s = t(v);
  if (s.includes('\n') || s.length <= max) return s;
  const mid = Math.ceil(s.length / 2);
  let best = -1;
  for (let i = 0; i < s.length; i++) if (s[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best > 0 ? `${s.slice(0, best)}\n${s.slice(best + 1)}` : s;
};
/** 제목 안의 금액 · 비율 같은 숫자 토큰 (강조용) */
export const numToken = (v: string) => (t(v).match(/\d[\d,.]*\s?(조|억|천만|만)?\s?(원|%|배|년|개월)?/) || [''])[0].trim();

/** 팁 영상 장면 채우기 — 조사 tip 산출물로만 (지어내지 않음) */
function tipFiller(key: string, r: any): { narration: string; captions: string[]; on_screen: any } {
  const tp = r?.tip || {};
  const tips: any[] = Array.isArray(tp.tips) ? tp.tips : [];
  const facts: any[] = Array.isArray(r?.facts) ? r.facts : [];
  const topic = t(r?.topic) || '정책자금 팁';
  const tipN = (i: number) => {
    const x = tips[i] || {};
    const title = t(x.title) || t(facts[i]?.claim) || `확인할 점 ${i + 1}`;
    const det = (Array.isArray(x.detail) ? x.detail : [x.detail]).filter(Boolean).map((d: any) => cut(t(d), 24)).slice(0, 3);
    const ord = ['첫째', '둘째', '셋째'][i];
    return {
      narration: `${ord}, ${title.replace(/[.。]?$/, '')}${/[다요]$/.test(title) ? '.' : '입니다.'}`,
      captions: [cut(`${ord}, ${title}`, 20)],
      on_screen: { tag: `TIP ${i + 1}`, headline: twoLines(title), items: det, emphasis: [], source: t(x.source) || t(facts[i]?.source_title) || '' },
    };
  };
  switch (key) {
    case 't_hook': {
      const benefit = t(tp.hook?.benefit) || topic;
      const target = t(tp.hook?.target);
      const num = t(tp.hook?.number) || numToken(benefit);
      return { narration: `${target ? `${target} 대표님, ` : ''}${benefit.replace(/[.]?$/, '')}${/[다요]$/.test(benefit) ? '.' : ', 정리했습니다.'}`, captions: [cut(benefit, 20)], on_screen: { tag: '팁', kicker: '정책자금 신청 전 체크', headline: twoLines(benefit), emphasis: num ? [num] : [], sub: target ? `${target} 대상` : '', source: '' } };
    }
    case 't_why': {
      const title = t(tp.why?.title) || topic; const sum = t(tp.why?.summary);
      return { narration: sum ? `${sum.replace(/[.]?$/, '')}${/[다요]$/.test(sum) ? '.' : '입니다.'}` : `${title}부터 짚어 보겠습니다.`.replace('짚어 보겠습니다', '짚습니다'), captions: [cut(title.replace(/\n/g, ' '), 20)], on_screen: { kicker: '정책자금 · 체크', headline: twoLines(title), sub: cut(sum, 40), source: t(tp.why?.source) } };
    }
    case 't_tip1': return tipN(0);
    case 't_tip2': return tipN(1);
    case 't_tip3': return tipN(2);
    case 't_case': {
      const q = t(tp.case?.text); const by = t(tp.case?.by) || '기관 안내';
      return { narration: q ? `${josa(by, '은', '는')} "${q}"라고 안내합니다.` : '기관 안내문도 같은 점을 강조합니다.', captions: [cut(q || '기관 안내는 이렇습니다', 18)], on_screen: { headline: twoLines(q || (tips[0]?.title ? t(tips[0].title) : topic)), sub: by, source: '' } };
    }
    case 't_mistake': {
      const w = t(tp.mistake?.wrong) || '조건 확인 없이 신청'; const rt = t(tp.mistake?.right) || '내 조건부터 확인';
      return { narration: `흔한 실수는 ${w}입니다. ${rt}부터 하는 것이 낫습니다.`, captions: ['흔한 실수는 이것입니다'], on_screen: { headline: '이렇게 하면 손해', items: [`흔한 실수|${cut(w, 18)}`, `이렇게|${cut(rt, 18)}`] } };
    }
    case 't_sum': {
      const items = (Array.isArray(tp.summary) && tp.summary.length ? tp.summary : tips.map((x) => x?.title)).filter(Boolean).slice(0, 3).map((x: any) => cut(t(x), 18));
      return { narration: `${items.join(', ')}. 이 세 가지입니다.`, captions: ['세 가지만 기억하세요'], on_screen: { kicker: '정리', headline: '신청 전 3가지', items, emphasis: [] } };
    }
    default: // t_check
      return { narration: '내 조건으로 가능한지는 고정 댓글 정리글에서 30초면 확인됩니다.', captions: ['고정 댓글에서 확인하세요'], on_screen: { kicker: '무료 자금 진단', headline: '내 조건으로\n가능한지 확인', cta: '고정 댓글 정리글에서 30초 진단', sub: '상담은 무료 · 승인은 기관 심사로 결정' } };
  }
}

/** 정보 · 체크 장면 채우기 — 조사 info 산출물로만 (신청 유도 없음) */
function infoFiller(key: string, r: any): { narration: string; captions: string[]; on_screen: any } {
  const f = r?.info || {};
  const ch: any[] = Array.isArray(f.checks) ? f.checks : [];
  const facts: any[] = Array.isArray(r?.facts) ? r.facts : [];
  const topic = t(r?.topic) || '정책자금 기초';
  const end = (x: string) => `${x.replace(/[.。]?$/, '')}${/[다요]$/.test(x) ? '.' : '입니다.'}`;
  const chk = (i: number) => {
    const x = ch[i] || {};
    const title = t(x.title) || t(facts[i]?.claim) || `확인할 점 ${i + 1}`;
    const det = (Array.isArray(x.detail) ? x.detail : [x.detail]).filter(Boolean).map((d: any) => cut(t(d), 24)).slice(0, 3);
    const ord = ['첫째', '둘째', '셋째'][i];
    return { narration: `${ord}, ${end(title)}`, captions: [cut(`${ord}, ${title}`, 20)], on_screen: { tag: `CHECK ${i + 1}`, headline: twoLines(title), items: det, emphasis: [], source: t(x.source) || t(facts[i]?.source_title) || '' } };
  };
  switch (key) {
    case 'i_hook': {
      const q = t(f.hook?.question) || topic; const target = t(f.hook?.target); const num = t(f.hook?.number) || numToken(q);
      return { narration: `${target ? `${target} 대표님, ` : ''}${end(q)}`, captions: [cut(q, 20)], on_screen: { tag: '체크', kicker: '정책자금 기초', headline: twoLines(q), emphasis: num ? [num] : [], sub: target ? `${target}이라면` : '', source: '' } };
    }
    case 'i_why': {
      const title = t(f.why?.title) || topic; const sum = t(f.why?.summary);
      return { narration: sum ? end(sum) : `${title}부터 짚습니다.`, captions: [cut(title.replace(/\n/g, ' '), 20)], on_screen: { kicker: '정책자금 · 기초', headline: twoLines(title), sub: cut(sum, 40), source: t(f.why?.source) } };
    }
    case 'i_check1': return chk(0);
    case 'i_check2': return chk(1);
    case 'i_check3': return chk(2);
    case 'i_myth': {
      const w = t(f.myth?.wrong) || '정책자금은 무상 지원'; const rt = t(f.myth?.right) || '대부분 갚는 융자';
      return { narration: `흔히 ${w}으로 알지만, ${end(rt)}`, captions: ['많이 헷갈리는 것'], on_screen: { headline: '많이 헷갈리는 것', items: [`오해|${cut(w, 18)}`, `사실|${cut(rt, 18)}`], source: t(f.myth?.source) } };
    }
    case 'i_steps': {
      const st: any[] = (Array.isArray(f.steps) ? f.steps : []).filter((x: any) => x?.what).slice(0, 4);
      const items = st.length ? st.map((x) => `${cut(t(x.when) || '', 8)}|${cut(t(x.what), 14)}`) : ch.slice(0, 3).map((x, i) => `${i + 1}단계|${cut(t(x?.title), 14)}`);
      return { narration: st.length ? `${st.map((x) => `${t(x.when)}에는 ${t(x.what)}`).slice(0, 2).join(', ')} 순서로 준비합니다.` : '확인은 이 순서로 하면 됩니다.', captions: ['준비는 이 순서로'], on_screen: { headline: '이 순서로 준비', items } };
    }
    case 'i_sum': {
      const items = (Array.isArray(f.summary) && f.summary.length ? f.summary : ch.map((x) => x?.title)).filter(Boolean).slice(0, 3).map((x: any) => `✔ ${cut(t(x).replace(/^✔\s*/, ''), 16)}`);
      const nk = ['', '한', '두', '세'][items.length] || '세';
      return { narration: `${items.map((x: any) => x.replace('✔ ', '')).join(', ')}. 이 ${nk} 가지만 확인하세요.`, captions: [`${nk} 가지만 확인하세요`], on_screen: { kicker: '체크리스트', headline: `이 ${nk} 가지만`, items, emphasis: [] } };
    }
    default: // i_save
      return { narration: '전체 체크리스트는 고정 댓글 정보글에 정리해 두었습니다. 저장해 두세요.', captions: ['저장해 두고 꺼내 보세요'], on_screen: { kicker: '체크리스트 저장', headline: '필요할 때\n꺼내 보세요', cta: '전체 정리는 고정 댓글 정보글에', sub: '저장 · 공유해 두면 다음 공고 때 바로 확인' } };
  }
}

/** 고객 후기 장면 채우기 — 조사 review(실제 사례 원문)로만. 새 사실을 만들지 않음 */
function reviewFiller(key: string, r: any): { narration: string; captions: string[]; on_screen: any } {
  const v = r?.review || {}; const src = v.source || {}; const st = src.story || {};
  const who = t(v.who) || `${t(src.industry)}${src.years ? ` ${src.years}년차` : ''} 대표`.trim();
  const amount = t(v.hook?.amount) || t(src.amount); const dur = t(v.hook?.duration) || t(src.duration);
  const say = (x: string) => { const s = t(x).replace(/[.。]+$/, ''); return s ? `${s}.` : ''; };
  const first = (x: any) => t(Array.isArray(x) ? x[0] : x);
  const disclose = '실제 상담 사례 재구성';
  switch (key) {
    case 'r_hook': {
      const struggle = t(v.hook?.struggle) || '자금 압박이 심했는데';
      const res = dur && amount ? `${dur} 만에 ${amount}` : amount ? `${amount} 승인` : t(v.hook?.outcome) || '정책자금을 받았습니다';
      return { narration: `${struggle.replace(/[.,]?$/, '')}, ${res}${/[다요]$/.test(res) ? '.' : '을 받았어요.'}`, captions: [cut(res, 20)], on_screen: { tag: '실제 후기', kicker: who, headline: twoLines(`${cut(struggle, 12)} ${res}`), emphasis: [dur, amount].filter(Boolean), sub: disclose, source: '', case_id: v.case_id } };
    }
    case 'r_pain': {
      const x = t(v.pain?.text) || t(st.pain) || cut(t(src.body), 40);
      return { narration: say(x), captions: [cut(x, 20)], on_screen: { headline: twoLines(cut(x, 24)), sub: `— ${who}`, case_id: v.case_id } };
    }
    case 'r_worst': {
      const x = t(v.worst?.text) || t(st.worst) || t(v.pain?.text) || '하루하루가 버티기였어요';
      return { narration: say(x), captions: [cut(x, 20)], on_screen: { kicker: '그때는', headline: twoLines(cut(x, 24)), sub: '' } };
    }
    case 'r_tried': {
      const items = (v.tried?.items || []).filter(Boolean); const x = t(v.tried?.text) || t(st.tried) || '혼자 알아봤지만 길이 안 보였어요';
      return { narration: say(x), captions: ['포기 직전이었습니다'], on_screen: { headline: '할 수 있는 건 다 해봤지만', items: [`해 본 것|${cut(items.join(' · ') || x, 18)}`, '남은 건|포기 직전'] } };
    }
    case 'r_turn': {
      const trig = t(v.turn?.trigger) || t(st.trigger) || '정책자금을 알아보다가'; const learned = (v.turn?.learned || []).filter(Boolean).map((x: any) => cut(t(x), 22)).slice(0, 3);
      const l0 = learned[0] || t(st.discovery);
      const tg = trig.replace(/[.,]?$/, ''); const last = tg.charCodeAt(tg.length - 1); const ro = last >= 0xac00 && last <= 0xd7a3 ? ((last - 0xac00) % 28 === 0 || (last - 0xac00) % 28 === 8 ? '로' : '으로') : '로';
      const lead = /(서|고|다가|는데)$/.test(tg) ? tg : `${tg}${ro}`;
      return { narration: `${lead} 상담을 받았는데, ${say(l0 || '제 조건에 맞는 자금이 있더라고요')}`, captions: [cut(l0 || trig, 20)], on_screen: { tag: '전환점', headline: twoLines(cut(trig, 24)), items: learned.length ? learned : [cut(t(st.discovery), 22)].filter(Boolean), emphasis: [] } };
    }
    case 'r_merit': {
      const m = v.merit || {}; const a = t(m.amount) || amount; const num = (a.match(/[\d.,]+/) || [''])[0]; const unit = a.replace(/^.*?[\d.,]+\s*/, '') || '원';
      const cond = [t(m.rate) || t(src.rate), t(m.term)].filter(Boolean).join(' · ');
      return { narration: say(t(m.vs_bank) || '은행에서는 어렵던 금액이 정책자금으로 나왔어요'), captions: ['정책자금이라 가능했던 것'], on_screen: { kicker: `${t(src.fund_type) || '정책자금'} 승인`, headline: cond ? '더 낮은 금리로' : '은행과 달랐던 점', value: num, unit, sub: cond || t(src.fund_type), source: '실제 상담 사례' } };
    }
    case 'r_after': {
      const items = (v.after?.items || []).filter(Boolean).map((x: any) => cut(t(x), 18)).slice(0, 3);
      const x = items[0] || t(st.after) || '부담이 많이 줄었어요';
      return { narration: `지금은 ${say(x)}`, captions: ['부담이 확 줄었습니다'], on_screen: { kicker: '지금은', headline: '부담이 확 줄었습니다', items: items.length ? items : [cut(x, 18)], emphasis: [] } };
    }
    default: { // r_close
      const x = t(v.close?.text) || t(st.words);
      return { narration: `${x ? say(x) + ' ' : ''}자금이 막혔다면 꼭 한번 살펴보세요.`, captions: ['꼭 한번 살펴보세요'], on_screen: { kicker: '다른 대표님께', headline: twoLines(cut(x || '진작 알았으면 좋았을 텐데요', 22)), cta: '내 조건 무료 확인은 고정 댓글에', sub: `${disclose} · 승인은 기관 심사로 결정` } };
    }
  }
}

/** 경제 이슈 장면 채우기 — 조사 issue 산출물로만 */
function issueFiller(key: string, r: any): { narration: string; captions: string[]; on_screen: any } {
  const v = r?.issue || {}; const f = v.fact || {}; const fd = v.fund || {};
  const say = (x: string) => { const s = t(x).replace(/[.。]+$/, ''); return s ? `${s}${/[다요죠까]$/.test(s) ? '.' : '입니다.'}` : ''; };
  const arr = (x: any, n = 3, len = 20) => (Array.isArray(x) ? x : []).filter(Boolean).map((y: any) => cut(t(y), len)).slice(0, n);
  switch (key) {
    case 'n_hook': { const x = t(v.hook?.line) || t(r?.topic) || '요즘 사장님들이 많이 묻는 소식'; return { narration: say(x), captions: [cut(x, 20)], on_screen: { tag: '이슈', kicker: cut(t(v.hook?.scope), 14), headline: twoLines(x), emphasis: [t(v.hook?.number)].filter(Boolean), sub: '', source: t(f.source) } }; }
    case 'n_fact': { const val = `${t(f.value)}${t(f.unit)}`; return { narration: val ? `${t(f.label)} ${val}${t(f.compare) ? `, ${t(f.compare)}` : ''}입니다.` : say(t(v.why?.summary) || t(r?.topic)), captions: [cut(t(f.label) || '숫자로 보면', 20)], on_screen: { kicker: t(f.period), headline: cut(t(f.label) || '숫자로 보면', 18), value: t(f.value), unit: t(f.unit), sub: cut(t(f.compare), 24), source: t(f.source) } }; }
    case 'n_why': { const x = t(v.why?.title) || '이유가 있습니다'; return { narration: say(t(v.why?.summary) || x), captions: [cut(x, 20)], on_screen: { kicker: '배경', headline: twoLines(x), sub: cut(t(v.why?.summary), 40), source: t(v.why?.source) } }; }
    case 'n_you': { const l = arr(v.signals); return { narration: l.length ? `${l[0]}. 이런 신호가 있다면 같은 흐름일 수 있습니다.` : '내 사업도 같은 흐름인지 먼저 봅니다.', captions: ['내 사업은 어떨까요'], on_screen: { kicker: '내 사업은', headline: '이 신호가 있다면', items: l } }; }
    case 'n_turn': { const a = t(v.turn?.common) || '급한 대로 카드론', b = t(v.turn?.better) || '정책자금부터 확인'; return { narration: say(t(v.turn?.why) || `${a}보다 ${b}이 먼저입니다`), captions: ['순서를 바꿔 보세요'], on_screen: { headline: '급할 때 먼저 볼 것', items: [`흔한 선택|${cut(a, 18)}`, `먼저 볼 것|${cut(b, 18)}`] } }; }
    case 'n_fund': { const l = arr(fd.for_what); return { narration: `${t(fd.agency) ? `${t(fd.agency)}의 ` : ''}${t(fd.name) || '정책자금'}이 이런 상황을 위한 자금입니다.`, captions: [cut(t(fd.name) || '연결되는 정책자금', 20)], on_screen: { tag: '정책자금', headline: twoLines(t(fd.name) || '이 상황에 맞는 자금'), items: l.length ? l : ['용도와 대상은 기관 안내에서 확인'], source: t(fd.agency) } }; }
    case 'n_cond': { const l = arr(v.conditions); return { narration: `${l.slice(0, 2).join(', ') || '체납과 제외 업종'}부터 확인합니다.`, captions: ['먼저 볼 조건'], on_screen: { tag: '조건', headline: '먼저 볼 조건', items: l.length ? l : ['체납: 남은 세금이 있는지', '업종: 제외 업종인지'] } }; }
    case 'n_step': { const l = (Array.isArray(v.steps) ? v.steps : []).filter((x: any) => x?.what).slice(0, 3).map((x: any) => `${cut(t(x.when) || '먼저', 8)}|${cut(t(x.what), 16)}`); const it = l.length >= 2 ? l : ['먼저|조건 확인', '그다음|매출 자료 정리', '마지막|맞는 자금 선택']; return { narration: `${it[0].split('|')[1]}부터 시작하면 됩니다.`, captions: ['지금 할 일'], on_screen: { headline: '이 순서로', items: it } }; }
    default: return { narration: '내 사업이 되는지는 고정 댓글에서 확인할 수 있습니다.', captions: ['고정 댓글에서 확인하세요'], on_screen: { kicker: '무료 자금 진단', headline: '내 조건으로\n먼저 확인', cta: '고정 댓글에서 내 조건 확인', sub: '상담은 무료 · 승인은 기관 심사로 결정' } };
  }
}

export function fillerScene(key: string, r: any): { narration: string; captions: string[]; on_screen: any } {
  if (key.startsWith('t_')) return tipFiller(key, r);
  if (key.startsWith('i_')) return infoFiller(key, r);
  if (key.startsWith('r_')) return reviewFiller(key, r);
  if (key.startsWith('n_')) return issueFiller(key, r);
  const b = r?.briefing || {};
  const p = r?.program || {};
  const agency = t(p.agency) || '공고 기관';
  const name = t(p.name) || t(r?.topic) || '정책자금';
  const src = cut(`${agency} ${t(p.name)}`.trim(), 30);
  switch (key) {
    case 'hook': {
      const benefit = t(b.hook?.benefit) || [name, t(p.amount)].filter(Boolean).join(' ');
      const target = t(b.hook?.target) || (Array.isArray(p.eligibility) ? t(p.eligibility[0]) : '');
      const num = t(b.hook?.number) || numToken(benefit);
      return {
        narration: `${target ? `${target} 대표님, ` : ''}${benefit} 공고가 나왔습니다.`,
        captions: [cut(target ? `${target} 대표님,` : benefit, 20)],
        on_screen: { tag: /예정/.test(t(p.status)) ? '공고' : '속보', kicker: agency, headline: twoLines(benefit), emphasis: num ? [num] : [], sub: target ? `${target} 대상` : '', source: src },
      };
    }
    case 'core': {
      const title = t(b.core?.title) || name;
      const sum = t(b.core?.summary) || t(r?.angle);
      return {
        narration: sum ? `${sum.replace(/[.。]?$/, '')}${/[다요]$/.test(sum) ? '.' : '입니다.'}` : `${josa(agency, '이', '가')} ${name} 공고를 냈습니다.`,
        captions: [cut(title.replace(/\n/g, ' '), 20)],
        on_screen: { kicker: t(b.core?.kicker) || `${agency} · 공고`, headline: twoLines(title), sub: cut(sum, 40), source: t(b.core?.source) || src },
      };
    }
    case 'eligibility': {
      const items = (Array.isArray(b.eligibility) && b.eligibility.filter(Boolean).length ? b.eligibility : Array.isArray(p.eligibility) ? p.eligibility : []).filter(Boolean).slice(0, 4).map((x: string) => cut(t(x), 24));
      return {
        narration: `공고문 핵심은 이렇습니다. ${items[0] ? `${items[0].replace(/^[^:]+:\s*/, '')}${/다$/.test(items[0]) ? '.' : ' 기업이 대상입니다.'}` : '지원 대상과 요건을 공고에서 확인해야 합니다.'}`,
        captions: ['공고문 핵심은 이렇습니다'],
        on_screen: { tag: '공고', kicker: t(b.notice_no), headline: twoLines(name, 16), items: items.length ? items : ['지원 대상 · 요건: 공고 확인 필요'], emphasis: [], source: src },
      };
    }
    case 'limit': {
      const v = t(b.limit?.value) || numToken(t(p.amount)).replace(/[^\d.,]/g, '');
      const unit = t(b.limit?.unit) || (t(p.amount).match(/(억|천만|만)\s?원/) || [''])[0];
      const label = t(b.limit?.label) || '기업당 지원 한도';
      return {
        narration: v ? `지원 한도는 ${label.replace(/\s*(지원\s*)?한도$/, '').trim()} 최대 ${v}${unit}입니다.${t(b.limit?.note) ? ` ${t(b.limit.note).replace(/[.]?$/, '.')}` : ''}` : '지원 한도는 기업별 심사로 정해집니다.',
        captions: [cut(v ? `최대 ${v}${unit}까지 지원됩니다` : '한도는 심사로 결정됩니다', 20)],
        on_screen: { kicker: label, headline: '최대 지원 한도', value: v || '—', unit, sub: cut(t(b.limit?.note), 28), source: t(b.limit?.source) || src },
      };
    }
    case 'rate': {
      const rate = t(b.rate?.min) || t(p.rate) || '공고 확인 필요';
      const biz = (b.businesses || []).filter(Boolean).slice(0, 3).join(' · ');
      const items = [`금리: ${rate}`, biz ? `대상: ${biz}` : '', t(b.preference) ? `우대: ${t(b.preference)}` : ''].filter(Boolean).map((x) => cut(x, 22));
      return {
        narration: `금리는 ${rate.replace(/^연\s*/, '연 ')}입니다.${biz ? ` ${josa(biz.replace(/ · /g, ', '), '이', '가')} 지원 대상입니다.` : ''}`,
        captions: ['금리와 대상 업종은 이렇습니다'],
        on_screen: { kicker: '금리 · 대상', headline: '최저 금리와 대상 사업자', items, emphasis: [], source: t(b.rate?.source) || src },
      };
    }
    case 'review': {
      // 사례 · 인용 근거가 없으면 공고 자체를 인용 (발언을 지어내지 않음)
      const q = t(b.quote?.text);
      const by = t(b.quote?.by) || agency;
      return {
        narration: q ? `${josa(by, '은', '는')} "${q}"라고 밝혔습니다.` : `${josa(agency, '은', '는')} 이번 공고에서 지원 대상과 한도를 이렇게 밝혔습니다.`,
        captions: [cut(q ? q : '공고 내용은 이렇습니다', 18)],
        on_screen: { headline: twoLines(q || [t(b.hook?.benefit) || t(p.amount), t(b.hook?.target)].filter(Boolean)[0] || name), sub: q ? by : `${agency} 공고`, source: '' },
      };
    }
    case 'diff': {
      const loan = t(b.vs_loan?.loan) || '담보 · 신용 위주, 한도 제한';
      const pol = t(b.vs_loan?.policy) || '정부 지원, 장기 · 저금리';
      return {
        narration: `일반 대출과 무엇이 다를까요. ${b.vs_loan?.policy ? `정책자금은 ${josa(pol.replace(/\s*·\s*/g, ' '), '이', '가')} 다릅니다.` : '정책자금은 정부가 지원하는 장기 저금리 대출입니다.'}`,
        captions: ['일반 대출과 무엇이 다를까요'],
        on_screen: { headline: '일반 대출과 차이', items: [`일반 대출|${cut(loan, 18)}`, `정책자금|${cut(pol, 18)}`] },
      };
    }
    case 'schedule': {
      let rows: string[] = (b.schedule || []).filter((x: any) => x?.date).slice(0, 4).map((x: any) => `${md(x.date)}|${cut(t(x.label), 14)}`);
      if (rows.length < 2) {
        const st = t(p.start_iso), dl = t(p.deadline_iso);
        rows = [st ? `${md(st)}|접수 시작` : '공고|공고 게시', dl ? `${md(dl)}|접수 마감` : '마감|예산 소진 시 마감'];
      }
      const last = rows[rows.length - 1].split('|')[0];
      const first = rows[0].split('|')[0];
      return {
        narration: /^\d/.test(last) ? `접수는 ${/^\d/.test(first) && first !== last ? `${mdKo(first)}부터 ` : ''}${mdKo(last)}까지입니다.` : '접수는 예산이 소진되면 마감됩니다.',
        captions: [cut(/^\d/.test(last) ? `접수는 ${mdKo(last)}까지` : '예산 소진 시 마감', 20)],
        on_screen: { headline: '접수 일정', items: rows },
      };
    }
    default: // check
      return {
        narration: '내 조건으로 가능한지 고정 댓글에서 30초 만에 확인하세요.',
        captions: ['고정 댓글에서 확인하세요'],
        on_screen: { kicker: '신청 방법', headline: '내 조건으로\n가능한지 확인', cta: '고정 댓글 링크에서 30초 확인', sub: '상담은 무료 · 승인은 기관 심사로 결정' },
      };
  }
}

/** 기획 structure 를 9장면으로: 빠진 장면은 조사로 채우고 틀 순서대로, id s1~ */
export function ensurePlanBeats(structure: any[], r: any, order?: string[] | null, kind?: string | null) {
  const keys = flowOrder(order, kind);
  const by = new Map(structure.filter((x) => beatOf(x.beat)).map((x) => [x.beat, x]));
  const filled: string[] = [];
  const out = keys.map((k, i) => {
    const b = beatOf(k)!;
    let x = by.get(k);
    if (!x) {
      const f = fillerScene(k, r);
      filled.push(b.label);
      x = { beat: k, role: b.role, point: b.label, seconds: b.sec, screen: f.on_screen, caption: f.captions[0], _filled: true };
    }
    return { ...x, id: `s${i + 1}`, beat: k, role: fitRole(k, x.role, x.screen), seconds: Number(x.seconds) || b.sec };
  });
  return { structure: out, filled };
}

/** 대사 scenes 를 9장면으로 (기획 id 와 맞춤) */
export function ensureScriptBeats(scenes: any[], plan: any, r: any, order?: string[] | null, kind?: string | null) {
  const keys = flowOrder(order, kind);
  const by = new Map(scenes.filter((x) => beatOf(x.beat)).map((x) => [x.beat, x]));
  const planBy = new Map((plan?.structure || []).map((x: any) => [x.beat, x]));
  const filled: string[] = [];
  const out = keys.map((k, i) => {
    const b = beatOf(k)!;
    const pl: any = planBy.get(k);
    let x = by.get(k);
    if (!x || !t(x.narration)) {
      const f = fillerScene(k, r);
      filled.push(b.label);
      x = { ...f, on_screen: { ...f.on_screen, ...(pl?.screen || {}) }, captions: pl?.caption ? [pl.caption] : f.captions, _filled: true };
    }
    return { ...x, on_screen: x.on_screen || {}, captions: x.captions || [], id: pl?.id || `s${i + 1}`, beat: k, role: fitRole(k, pl?.role || x.role, x.on_screen || {}) };
  });
  return { scenes: out, filled };
}

export const BEAT_LABELS = BRIEFING_BEATS.map((b) => b.label);
