export type Settings = {
  brand: string;
  site_url: string;
  voice_id: string;
  tts_model: string;
  tts_speed: number;
  /** 브리핑 장면 순서 (beat 키: hook…check) — 비어 있거나 예전 role 순서면 기본 9장면 */
  news_flow_order?: string[];
  /** 브리핑 틀 고정 (기본 켬): 9장면 보충 · 언론사 네이비 스타일 · '정책자금 브리핑' 자막 · 장식 레이어 없음 */
  briefing_lock?: boolean;
  news_flow_history?: { order: string[]; at: string; by: string; from?: string }[];
  /** AI 목소리 제공자·예비 순서·제공자별 목소리 (worker/video/tts-core.ts) */
  tts_provider?: 'fish' | 'elevenlabs' | 'google' | 'openai' | 'oss';
  tts_fallback?: ('fish' | 'elevenlabs' | 'google' | 'openai' | 'oss')[];
  fish_voice_name?: string;
  eleven_voice_id?: string; eleven_voice_name?: string; eleven_model?: string; eleven_stability?: number; eleven_similarity?: number; eleven_style?: number;
  /** BGM 공장 기본 음량 (0~0.5) · 엔딩 카드 */
  bgm_volume?: number;
  outro_on?: boolean; outro_url?: string; outro_tagline?: string; outro_sec?: number; outro_logo_url?: string;
  google_voice?: string; google_lang?: string;
  openai_tts_model?: string; openai_tts_voice?: string; openai_tts_instructions?: string;
  oss_tts_model?: string; oss_tts_voice?: string;
  auto_publish: boolean;
  daily_enabled: boolean;
  default_hashtags: string[];
  cta_text: string;
  target: string;
  research_scope?: 'all' | 'target'; // v64 조사 대상 범위 (기본 all = 모든 사업자)
  phrases_off?: boolean; trend_off?: boolean; polish_off?: boolean; looks_off?: boolean; flow_fixed?: boolean; // v65 끄기 스위치 (기본은 모두 켜짐)
  research_target_only?: boolean;    // v64 true 면 설정 타깃 공고만
  banned_phrases: string[];
  offers: string;
  offer_rules: string;
  lead_webhook: string;
  mcp_servers: { name: string; url: string; token?: string }[];
  llm_chain: string[];
  notify_emails: string[];
  notify_events: string[];
  lead_notify?: boolean;          // 새 신청(DB) 즉시 이메일 (기본 켬)
  lead_notify_emails?: string[];  // 새 신청 알림 받는 사람 (비우면 notify_emails)
  learn_mode: 'off' | 'propose' | 'auto';
  learn_min: number;
  learn_from_edits: boolean;
  export_github: boolean;
  github_data_repo: string;
  github_data_branch: string;
  export_sheets: boolean;
  sheets_id: string;
  sheets_webhook: string;
  sheets_secret: string;
  fewshot_k: number;
  fewshot_min_score: number;
  youtube_channel: string;
  instagram_account: string;
  channel_lookback_days: number;
  editorial_enabled: boolean;
  novelty_strength: number;
  explore_rate: number;
  cooldown_days: number;
  perf_to_learning: boolean;
  perf_weights: Record<string, number>;
  /** 오늘의 정책자금 홈페이지 연동 (lib/tpf-site.ts) */
  tpf_site_url?: string;        // 홈페이지 주소 — 추적 링크 go.html · 정보글
  tpf_admin_url?: string;       // 홈페이지 관리자 주소 — /api/integration/*
  tpf_post_on_publish?: boolean; // 업로드되면 정보글 자동 발행
  tpf_slug_mode?: 'number' | 'ai' | 'code';  // 홈페이지 세부 주소: number(info-8 · landing-8 · 기본) | ai(주제 영문 주소) | code(notice-번호 · today.html?c=코드)
  tpf_lp_suffix?: string;         // 랜딩 주소 = 정보글 주소 + 이 접미사 (기본 -apply)
  tpf_short_links?: boolean;      // 채널 카피 링크를 짧게 (todaypolicyfund.co.kr/i/코드) · 기본 켬
  tpf_post_gate?: boolean;       // 07 정보글 승인 = 홈페이지 「정책자금 정보」 게시 성공 (기본 켬) · 04 랜딩 승인 때 오늘의 랜딩도 게시
  tpf_forward_leads?: boolean;   // 공장 랜딩 신청을 홈페이지 관리자로 전달
  program_watch_daily?: number;
  /** 정보글 대표 이미지 (lib/image-gen.ts) — auto: Nano Banana → GPT Image 키 있는 순 · stock: Pexels·Unsplash · none: 브랜드 카드 */
  image_provider?: 'auto' | 'openai' | 'gemini' | 'stock' | 'none';
  image_fallback?: boolean;       // 고른 제공자가 실패하면 다른 제공자로 (기본 켬)
  image_model_openai?: string;
  image_model_gemini?: string;
  image_quality?: 'low' | 'medium' | 'high'; // GPT Image 품질
  image_style?: string;           // 모든 그림에 덧붙일 스타일 (영문 권장)
  post_images?: number;          // 정보글 문단 이미지 개수 (0~8 · 기본 3)
  post_images_mode?: 'ai' | 'stills'; // 문단 AI 이미지 · 렌더 정지 화면
  flow_backend?: 'omni' | 'veo'; flow_model?: string; flow_resolution?: string; flow_auto?: 'off' | 'hook' | 'broll'; flow_auto_max?: number;
  flow_anchor_image?: string; flow_anchor_look?: string; flow_voice?: string; flow_style?: string;
  /** 관리자 상단 바깥 링크 — 비우면 기본값 (정보글 사이트 = 홈페이지 첫 화면, 오늘의 랜딩 = 홈페이지 이벤트 목록 events.html) */
  site_links?: { info?: string; landings?: string };  // 공고 변경 확인: 하루에 다시 확인할 공고 수 (0 = 끔, 기본 3)
};

export type ScriptScene = { id: string; narration: string; captions: string[] };
export type DesignScene = {
  id: string;
  layout: 'hook' | 'stat' | 'list' | 'compare' | 'quote' | 'cta';
  headline: string;
  sub?: string;
  items?: string[];
  value?: string;
  unit?: string;
  emphasis?: string[];
  motion?: 'pop' | 'slide' | 'typewriter' | 'countup' | 'zoom';
  icon?: string;
};
export type Design = {
  theme: { bg: string; bg2: string; accent: string; text: string; sub: string };
  fonts: { title: string; body: string };
  scale: { title: number; body: number; caption: number };
  scenes: DesignScene[];
};

export type Content = {
  id: string;
  slug: string;
  status: string;
  current_step: string | null;
  topic: string | null;
  research: any;
  plan: any;
  script: { total_chars?: number; scenes: ScriptScene[] } | null;
  design: Design | null;
  offer: any;
  editorial?: any;
  content_kind?: string | null;   // v51 briefing · tip · post_only
  reference_id?: number | null;
  copy: any;
  post: any;
  audio: any;
  images: { url: string; alt?: string }[];
  video_url: string | null;
  thumbnail_url: string | null;
  bgm_id: string | null;
  youtube_id: string | null;
  instagram_id: string | null;
  error: string | null;
  published_at: string | null;
  created_at: string;
};

export { FONT_NAMES as FONT_OPTIONS } from './fonts';
export const LAYOUTS = ['hook', 'stat', 'list', 'compare', 'quote', 'cta'] as const;
export const MOTIONS = ['pop', 'slide', 'typewriter', 'countup', 'zoom'] as const;

export type StepState = 'pending' | 'running' | 'review' | 'approved' | 'rejected' | 'stale' | 'failed';
export type StepRow = {
  content_id: string; step: string; state: StepState; attempts: number;
  decided_by: string | null; decision_note: string | null; feedback: string | null;
  ai_notes: any; ai_review: any; ai_output?: any; ai_input?: any;
  sop_hash?: string | null; freedom?: number | null; candidates?: number | null; pred_score?: number | null; refs?: number[] | null; checks: { level: 'error' | 'warn' | 'ok'; msg: string }[];
  started_at: string | null; finished_at: string | null; decided_at: string | null;
  provider: string | null; model: string | null;
  work_ms: number; wait_ms: number; input_tokens: number; output_tokens: number; updated_at: string;
};
