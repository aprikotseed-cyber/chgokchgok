// 앱 안 비서: 덕준님이 입력한 데이터만 보고 답해요. 인터넷이나 AI를 쓰지 않아요.
// 질문에서 ① 무엇을 묻는지 ② 어떤 항목인지(직접 등록한 이름) ③ 언제인지 를 뽑아서 답을 만들고,
// 애매하면 되묻고, 모르면 모른다고 말해요.
import { currentTotals, currentPayment, loanBalance, stockDetail, stockMarket, homeValue } from './projection.js?v=20261229a';
import { upcoming, fixedSummary, nextDue, fixedNext, cycleLabel, daysBetween, dateOnly, monthlyAmount, subsSummary } from './reminders.js?v=20261229a';
import { scheduleRecords, yearlySummary } from './records.js?v=20261229a';
import { nextScheduled, scheduleBalanceAt, paidRows, ymd } from './schedule.js?v=20261229a';
import { won, wonExact, mdw, pct } from './format.js?v=20261229a';
import { weeklyReview, goalProgress } from './goals.js?v=20261229a';
const RECORD_GOALS = ['exercise', 'distance', 'kcal', 'weight', 'books'];
import { journalAnswer } from './journal-ask.js?v=20261229a';
import { maturityEstimate, depositTotal } from './deposits.js?v=20261229a';
import { simulatePrepay, prepayFee } from './prepay.js?v=20261229a';
import { eventsOn, groupTasks, dueLabel, fromKey, parseQuickEvent, parseQuickTask, classifyEvent, eventLine, repeatLabel, parseEventInput } from './agenda.js?v=20261229a';

// ───── 글자 다루기 ─────
export const norm = (s) => String(s || '').toLowerCase().replace(/[\s·.,!?~'"()\-_/]+/g, '');

/** 두 문자열에서 연속으로 같은 가장 긴 부분의 길이 */
function lcs(a, b) {
  let best = 0;
  const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : 0;
      if (prev[j] > best) best = prev[j];
      diag = tmp;
    }
  }
  return best;
}

/** 받침에 따라 조사 고르기: josa('관리비', '은', '는') → '는' */
export function josa(word, withFinal, withoutFinal) {
  const ch = String(word).trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  let has;
  if (code >= 0 && code <= 11171) has = code % 28 !== 0;
  else if (/\d/.test(ch)) has = '0136780'.includes(ch) || ch === '0';
  else has = /[lmnr]/i.test(ch); // 영어: 대략적으로
  return has ? withFinal : withoutFinal;
}
const 은 = (w) => `${w}${josa(w, '은', '는')}`;
const 이에요 = (w) => `${w}${josa(w, '이에요', '예요')}`;

/** 이름이 질문에 들어 있는지 점수 (0이면 아님). 띄어쓰기·일부만 쓰기·작은 오타를 허용 */
function nameScore(q, name) {
  const n = norm(name);
  if (!n) return 0;
  if (q.includes(n)) return n.length + 2;
  if (n.length <= 2) return 0;
  const l = lcs(q, n);
  if (l >= 3) return l;
  // 앞부분만 줄여 말해도 (넷플 → 넷플릭스)
  return /[가-힣]/.test(n) && q.includes(n.slice(0, 2)) ? 2 : 0;
}

// ───── ③ 언제 ─────
export function parseTime(q, now) {
  const t = dateOnly(now);
  const y = t.getFullYear();
  const m = t.getMonth();
  const day = (d) => ({ kind: 'day', start: d, end: d });
  const month = (yy, mm) => ({ kind: 'month', start: new Date(yy, mm, 1), end: new Date(yy, mm + 1, 0), label: `${yy === y ? '' : `${yy}년 `}${((mm % 12) + 12) % 12 + 1}월` });
  const year = (yy) => ({ kind: 'year', year: yy, start: new Date(yy, 0, 1), end: new Date(yy, 11, 31), label: `${yy}년` });
  if (q.includes('오늘')) return { ...day(t), label: '오늘' };
  if (q.includes('내일') || /^낼(?!돈|이자|거|게|것)/.test(q) || /낼(일정|할일|약속|스케줄|뭐)/.test(q)) return { ...day(new Date(y, m, t.getDate() + 1)), label: '내일' };
  if (q.includes('모레')) return { ...day(new Date(y, m, t.getDate() + 2)), label: '모레' };
  const dow = (t.getDay() + 6) % 7; // 월요일 0
  const WD = '월화수목금토일';
  const md = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`;
  // 'X요일' (요일만 말하면 이번 주), '다음 주 X요일'
  const wd = q.match(/(다다음주)?(다음주|담주)?(이번주|금주)?([월화수목금토일])요일/);
  if (wd) {
    const d = new Date(y, m, t.getDate() - dow + (wd[1] ? 14 : wd[2] ? 7 : 0) + WD.indexOf(wd[4]));
    return { ...day(d), label: md(d) };
  }
  if (q.includes('주말')) {
    const next = /다음주|담주/.test(q) ? 7 : 0;
    const sat = new Date(y, m, t.getDate() - dow + 5 + next);
    return { kind: 'range', start: sat < t ? t : sat, end: new Date(y, m, t.getDate() - dow + 6 + next), label: next ? '다음 주말' : '이번 주말' };
  }
  const mdm = q.match(/(\d{1,2})월(\d{1,2})일/);
  if (mdm && Number(mdm[1]) <= 12) {
    let d = new Date(y, Number(mdm[1]) - 1, Number(mdm[2]));
    if (d < new Date(y, m, t.getDate() - 30)) d = new Date(y + 1, d.getMonth(), d.getDate());
    return { ...day(d), label: md(d) };
  }
  // '3일 뒤', '10일 후'
  const after = q.match(/(\d{1,3})일(뒤|후)/);
  if (after) { const d = new Date(y, m, t.getDate() + Number(after[1])); return { ...day(d), label: md(d) }; }
  // '26일'만 말하면 이번 달 26일, 이미 지났으면 다음 달 ('30일 동안'처럼 기간은 빼요)
  const dm = q.match(/(?:^|[^\d월])(\d{1,2})일(?!동안|간|째|치|전)/);
  if (dm && Number(dm[1]) >= 1 && Number(dm[1]) <= 31) {
    let d = new Date(y, m, Number(dm[1]));
    if (d < t) d = new Date(y, m + 1, Number(dm[1]));
    return { ...day(d), label: md(d) };
  }
  if (/다다음주/.test(q)) return { kind: 'range', start: new Date(y, m, t.getDate() + 14 - dow), end: new Date(y, m, t.getDate() + 20 - dow), label: '다다음 주' };
  if (/이번주|금주/.test(q)) return { kind: 'range', start: t, end: new Date(y, m, t.getDate() + 6 - dow), label: '이번 주' };
  if (/다음주|담주/.test(q)) return { kind: 'range', start: new Date(y, m, t.getDate() + 7 - dow), end: new Date(y, m, t.getDate() + 13 - dow), label: '다음 주' };
  if (/다음달|담달|내달/.test(q)) return month(y, m + 1);
  if (/지난달|저번달|전달/.test(q)) return month(y, m - 1);
  if (/이번달|이달|금월/.test(q)) return month(y, m);
  const ym = q.match(/(20\d\d)년(\d{1,2})월/);
  if (ym) return month(Number(ym[1]), Number(ym[2]) - 1);
  // '내년 2월', '올해 12월', '작년 3월': 해를 말로 하고 달까지 말하면 그 달
  const rel = q.match(/(재작년|작년|지난해|전년|올해|금년|내년|다음해|명년|내후년|후년)(\d{1,2})월/);
  if (rel && Number(rel[2]) >= 1 && Number(rel[2]) <= 12) {
    const off = { 재작년: -2, 작년: -1, 지난해: -1, 전년: -1, 올해: 0, 금년: 0, 내년: 1, 다음해: 1, 명년: 1, 내후년: 2, 후년: 2 }[rel[1]];
    return month(y + off, Number(rel[2]) - 1);
  }
  const yy = q.match(/(20\d\d)년/);
  if (yy) return year(Number(yy[1]));
  if (/작년|지난해|전년/.test(q)) return year(y - 1);
  if (/내년/.test(q)) return year(y + 1);
  if (/올해|금년|올한해/.test(q)) return year(y);
  const mm = q.match(/(\d{1,2})월/);
  if (mm && Number(mm[1]) >= 1 && Number(mm[1]) <= 12) {
    const k = Number(mm[1]) - 1;
    return { ...month(y, k), loose: true }; // 지난 달이면 문맥에 따라 내년으로
  }
  return null;
}

// ───── ② 어떤 항목 ─────
/** 고정지출을 다르게 부를 때 (이름에 왼쪽 말이 들어 있으면) */
const FIXED_ALIAS = { 휴대폰: ['핸드폰', '폰요금', '폰비', '휴대전화', '스마트폰'], 인터넷: ['와이파이요금', '인터넷요금'], 넷플릭스: ['넷플'], 유튜브: ['유튭', '유튜브'] };
/** 종목을 줄여 부를 때 */
const STOCK_KO = {
  '005930': ['삼전'], '000660': ['하이닉스', '하닉'], '035420': ['네이버'], '035720': ['카카오'], '005380': ['현대차'],
  AAPL: ['애플'], TSLA: ['테슬라'], NVDA: ['엔비디아'], MSFT: ['마이크로소프트', '마소'], GOOGL: ['구글', '알파벳'], GOOG: ['구글', '알파벳'],
  AMZN: ['아마존'], META: ['메타', '페이스북'], NFLX: ['넷플릭스주식'], VOO: ['뱅가드', 's&p500', 'snp500', '에스앤피'], QQQ: ['나스닥100', '큐큐큐'],
  SCHD: ['슈드'], SPY: ['spy'], AVGO: ['브로드컴'], KO: ['코카콜라'], O: ['리얼티인컴'],
};
const KIND_ALIAS = { 주택담보대출: ['주담대', '주택담보', '담보대출', '집대출'], 신용대출: ['신용대출', '마통', '마이너스통장'], 교직원공제회: ['공제회', '교직원공제회'] };

function findEntities(q, data, agenda) {
  const out = [];
  const add = (type, item, name, score) => score && out.push({ type, item, name, score });
  for (const x of data.deposits || []) add('deposit', x, x.name, nameScore(q, x.name));
  for (const s of data.savings || []) add('saving', s, s.name, Math.max(nameScore(q, s.name), s.kind && norm(s.kind).length >= 2 && q.includes(norm(s.kind)) ? 2 : 0));
  for (const s of data.stocks || []) {
    const ko = (STOCK_KO[String(s.ticker || '').toUpperCase()] || []).some((w) => q.includes(w)) ? 6 : 0;
    add('stock', s, s.name, Math.max(nameScore(q, s.name), s.ticker && q.includes(norm(s.ticker)) && norm(s.ticker).length >= 2 ? 10 : 0, ko));
  }
  for (const h of data.homes || []) add('home', h, h.name, Math.max(nameScore(q, h.name), nameScore(q, h.aptName)));
  for (const l of data.debts || []) {
    const alias = (KIND_ALIAS[l.kind] || []).some((a) => q.includes(norm(a))) ? 3 : 0;
    add('loan', l, l.name, Math.max(nameScore(q, l.name), alias));
  }
  for (const f of data.fixed || []) {
    const alias = Object.entries(FIXED_ALIAS).some(([k, ws]) => norm(f.name).includes(k) && ws.some((w) => q.includes(w))) ? 5 : 0;
    add('fixed', f, f.name, Math.max(nameScore(q, f.name), alias));
  }
  const cats = [...new Set((data.fixed || []).map((f) => f.category).filter(Boolean))];
  for (const c of cats) {
    if (q.includes(norm(c))) { out.push({ type: 'category', name: c, score: c.length + 1 }); continue; }
    // '기부·후원'처럼 묶인 분류는 한쪽만 말해도
    const part = c.split(/[·,/]/).map(norm).filter((x) => x.length >= 2).find((x) => q.includes(x));
    if (part) out.push({ type: 'category', name: c, score: part.length + 1 });
  }
  if (/국내주식|국내/.test(q)) out.push({ type: 'market', key: 'kr', name: '국내주식', score: 3 });
  if (/해외주식|해외|미국주식|미장/.test(q)) out.push({ type: 'market', key: 'us', name: '해외주식', score: 3 });
  if (/연금저축|연금계좌/.test(q)) out.push({ type: 'market', key: 'pension', name: '연금저축', score: 4 });
  if (agenda) {
    // 캘린더 종류 (운동 → Exercise …), 반려자 캘린더
    const calNames = [...new Set(agenda.events.map((e) => e.calName))];
    for (const [cal, words] of Object.entries(CAL_ALIAS)) {
      const name = calNames.find((n) => norm(n) === cal);
      if (name && (q.includes(cal) || words.some((w) => q.includes(w)))) out.push({ type: 'cal', name, score: 3 });
    }
    if (PARTNER_WORDS.some((w) => q.includes(w))) out.push({ type: 'partner', name: '반려자', score: 3 });
    // 일정·할일 제목 (점수는 4까지만: 등록한 자산 이름보다 앞서지 않게)
    // 숫자·날짜(2027년, 2월, 3시…)는 빼고 견줘요: '2027년 2월 상환액'이 '2027년 대학원 수업'에 붙지 않게
    const undate = (x) => norm(x).replace(/\d+(?:년|월|일|시|분|주)?/g, '');
    const qd = undate(q);
    const seen = new Set();
    for (const e of agenda.events) {
      if (seen.has(e.title)) continue;
      seen.add(e.title);
      // '상담 몇 시야' → '학부모 상담', '생신 언제야' → '엄마 생신' (제목 마지막 낱말)
      const last = undate(String(e.title).trim().split(/\s+/).at(-1));
      const sc = Math.max(nameScore(qd, undate(e.title)), last.length >= 2 && qd.includes(last) ? 3 : 0);
      if (sc >= 3) out.push({ type: 'event', item: e, name: e.title, score: Math.min(sc, 4) + (q.includes(norm(e.title)) ? 0.5 + norm(e.title).length / 100 : 0) });
    }
    for (const t of agenda.tasks) {
      const sc = nameScore(qd, undate(t.title));
      if (sc >= 3) out.push({ type: 'task', item: t, name: t.title, score: Math.min(sc, 4) });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

const CAL_ALIAS = {
  exercise: ['운동', '헬스', '러닝', '달리기', '필라테스', '수영', '요가'],
  cherish: ['데이트'],
  birthday: ['생일', '생신'],
  work: ['업무', '회의', '출장', '연수', '학교일정', '회사'],
  life: ['개인일정'],
};
const PARTNER_WORDS = ['반려자', '와이프', '아내', '남편', '배우자', '짝꿍', '내캘린더', '애인', '여자친구', '남자친구', '여친', '남친'];

// ───── ① 무엇을 ─────
const INTENTS = [
  { id: 'weekly', words: ['돌아보기', '돌아봐', '회고', '주간정리', '한주정리', '이번주어땠', '이번주정리', '주간리뷰', '주간돌아'] },
  { id: 'goals', words: ['목표', '진행률', '달성률', '얼마나달성'] },
  { id: 'brief', words: ['브리핑', '하루요약', '오늘요약', '오늘어때', '오늘하루', '하루일과'] },
  { id: 'schedule', words: ['일정', '약속', '스케줄', '캘린더', '달력', '뭐있', '뭐해', '계획', '바빠', '바쁘', '한가', '시간있', '시간돼', '몇시'], types: ['event', 'cal', 'partner'] },
  { id: 'tasks', words: ['할일', '할거', '해야할', '해야돼', '해야되', '해야될', '해야하', '투두', 'todo', '마감', '밀린', '못한', '안한', '끝낸', '완료한'], types: ['task'] },
  { id: 'net', words: ['총자산', '순자산', '재산', '내자산', '자산얼마', '자산이얼마', '전재산', '지난달대비', '얼마늘', '얼마줄'] },
  { id: 'saved', words: ['저축액', '저축얼마', '모은돈', '예금', '적금', '통장', '파킹'], types: ['saving'] },
  { id: 'home', words: ['주택', '아파트', '집값', '시세', '실거래', '부동산', '우리집'], types: ['home'] },
  { id: 'debtBal', words: ['남은원금', '잔액', '남은대출', '대출잔액', '빚', '대출얼마', '얼마남', '남았'], types: ['loan'] },
  { id: 'nextPay', words: ['다음상환', '상환일', '납부일', '상환액', '원리금', '얼마나가', '언제나가', '언제빠져', '얼마빠져', '내야', '낼돈', '갚을', '얼마내', '상환', '납부'], types: ['loan'] },
  { id: 'count', words: ['회차', '몇번', '몇회', '회남'], types: ['loan'] },
  { id: 'interest', words: ['이자', '낸이자', '이자얼마'], types: ['loan'] },
  { id: 'principalPaid', words: ['갚은', '상환한', '갚았', '낸원금', '갚은원금'], types: ['loan'] },
  { id: 'payoff', words: ['다갚', '완납', '언제끝', '만기', '상환끝', '다끝', '언제까지'], types: ['loan'] },
  { id: 'fixedTotal', words: ['고정지출', '고정비', '매달나가', '월지출', '정기지출', '구독료', '요금'], types: ['fixed', 'category'] },
  { id: 'remaining', words: ['남은출금', '남은지출', '남은결제', '앞으로나갈', '더나갈', '남은돈', '남은거'] },
  { id: 'upcoming', words: ['돈나갈', '나갈돈', '빠져나갈', '나가는거', '나갈거', '뭐나가', '출금', '결제'] },
  { id: 'stocks', words: ['주식', '평가', '수익', '수익률', '손익', '종목', 'etf', '얼마벌', '벌었'], types: ['stock', 'market'] },
  { id: 'fx', words: ['환율', '달러', '환차', '환율효과', '원달러'] },
  { id: 'savingRec', words: ['저축한', '저축기록', '넣은돈', '저축했', '모았'] },
  { id: 'help', words: ['도움', '뭘물어', '뭐물어', '할수있', '사용법', '도와', '뭐해줄', '기능'] },
  { id: 'hello', words: ['안녕', '고마워', '고맙', '하이', '수고', '감사'] },
];

/** 질문 하나에 대한 답. { text, chips: [{label, q}], unknown } */
/** 질문 하나에 대한 답. via: 어느 답이 나왔는지 (점검용) */
export function ask(question, data, market = {}, now = new Date(), agenda = null, memos = []) {
  return route(question, data, market, now, agenda, memos);
}

function route(question, data, market, now, agenda, memos) {
  const q = norm(question);
  if (!q) return { text: '궁금한 걸 적어 주세요.', chips: SUGGEST };
  const ctx = { q, raw: question, data, market, agenda, now: dateOnly(now), time: parseTime(q, now), ents: findEntities(q, data, agenda) };

  // '와이파이 비번 바뀜 메모해줘', '메모: …': 메모 남기기 (바로 저장) / '와이파이 메모 찾아줘': 메모 찾기
  if (MEMO_SAVE.test(q) || /^메모\s*[:：]/.test(question.trim())) return { via: 'memoSave', ...memoSave(question) };
  if (q.includes('메모')) return { via: 'memoFind', ...memoFind(q, memos) };
  // '보금자리 3천만원 먼저 갚으면 월상환액 얼마로 줄어?': 중도상환 계산
  if ((data.debts || []).length && asksPrepay(q)) return { via: 'prepay', ...prepayAnswer(ctx, question) };
  // '목요일 면담을 수요일 2시로 옮겨줘', '면담 일정 지워줘': 일정 옮기기·지우기 (확인 카드로)
  if (agenda && (MOVE_RE.test(q) || DEL_RE.test(q)) && !ctx.ents.some((e) => ['loan', 'fixed', 'saving', 'stock', 'home'].includes(e.type) && e.score >= 5)) {
    const r = changeAnswer(ctx, now);
    if (r) return { via: r.action?.kind === 'delete' ? 'delete' : 'move', ...r };
  }
  // '내일 3시 상담 넣어줘', '우유 사기 할일 추가해줘': 일정·할일 넣기 (확인 카드로)
  if (ADD_RE.test(q) && !ctx.ents.some((e) => ['loan', 'fixed', 'saving', 'stock', 'home'].includes(e.type) && e.score >= 5)) { const r = addAnswer(ctx, now); return { via: r.action?.kind === 'task' || r.action?.kind === 'tasks' ? 'addTask' : r.action ? 'addEvent' : 'add', ...r }; }
  // '이번 주 운동 몇 번 했어?', '올해 몇 권 읽었어?', '몸무게 얼마야?', '오늘 일기 썼어?': 기록(일기·독서·운동·몸무게)
  const jr = journalAnswer(ctx);
  if (jr) return jr;

  // 날씨·뉴스·로또처럼 차곡차곡에 없는 것
  if (OUT_OF_SCOPE.test(q) && !ctx.ents.some((e) => e.score >= 5)) return { text: '그건 차곡차곡에 없는 정보라 알려드릴 수 없어요. 일정·할일·메모·자산은 편하게 물어봐 주세요.', chips: SUGGEST, unknown: true, via: 'unknown' };
  // '청년미래적금 만기 예상 이자 알려줘': 예·적금 상품의 만기·이자·만기액
  const dep = ctx.ents.find((e) => e.type === 'deposit' && e.score >= 3);
  // 만기·이자를 물으면 예·적금 상품, 아니면 이름이 더 또렷하게 맞는 쪽(계좌 등)
  if (dep && !ADD_RE.test(q) && (/만기|이자|만기액|금리|타는|탈때/.test(q) || !ctx.ents.some((e) => e.type !== 'deposit' && e.score >= dep.score))) return { via: 'deposit', ...depositAnswer(ctx, dep.item) };
  // '가장 빠른 / 제일 먼저 / 다음에' 빠져나가는 것: 순서를 묻는 질문은 합계보다 먼저 봐요
  if (asksNext(q) && !ctx.ents.some((e) => e.type === 'loan' || e.type === 'fixed')) return H.nextOut(ctx);

  const scored = INTENTS.map((it) => {
    let score = it.words.reduce((a, w) => a + (q.includes(w) ? w.length : 0), 0);
    if (score && it.types && ctx.ents.some((e) => it.types.includes(e.type))) score += 2;
    return { it, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || (a.it.id === 'schedule') - (b.it.id === 'schedule'));
  // '대출 얼마 나가', '대출 얼마 내야 돼': 잔액이 아니라 낼 돈
  if (scored[0]?.it.id === 'debtBal' && /나가|나감|내야|낼|갚을|빠져|빠짐|상환액|납부/.test(q) && !/남은|남았|잔액|얼마남/.test(q)) scored.unshift({ it: INTENTS.find((x) => x.id === 'nextPay'), score: 99 });

  // '12월 2일 부장회식'처럼 날짜와 할 거리만 말하면: 일정인지 할일인지 물어봐요
  if (!scored.length && ctx.time?.kind === 'day' && agenda && !ctx.ents.some((e) => !['event', 'task'].includes(e.type))) {
    const r = chooseKind(ctx);
    if (r) return { via: 'choose', ...r };
  }
  // '성남미래 예산 쓰기'처럼 날짜 없이 할 거리만 말해도: 할일인지 일정인지 물어봐요 (날짜는 오늘)
  if (!scored.length && !ctx.time && agenda && !ctx.ents.some((e) => !['event', 'task'].includes(e.type))) {
    const r = chooseKind(ctx);
    if (r) return { via: 'choose', ...r };
  }
  // 시간만 있고 묻는 게 없으면: 일정을 연결했으면 그날 일정(나갈 돈 포함), 아니면 나갈 돈
  if (!scored.length && ctx.time && !ctx.ents.length) return agenda ? H.schedule(ctx) : H.upcoming(ctx);
  // 묻는 말 없이 항목 이름만 있으면 그 항목 요약
  if (!scored.length && ctx.ents.length) return entitySummary(ctx, ctx.ents[0]);
  if (!scored.length) return { text: '그건 아직 잘 모르겠어요. 아래처럼 물어보시면 바로 알려드릴게요.', chips: SUGGEST, unknown: true, via: 'unknown' };

  // 대출 이름이 없는데 다른 항목(고정지출·계좌 등) 이름이 있으면, 대출용 질문보다 그 항목 답이 맞아요
  const LOAN_INTENTS = ['nextPay', 'debtBal', 'count', 'payoff', 'interest', 'principalPaid'];
  const top = scored[0];
  const e0 = ctx.ents[0];
  // 등록한 이름을 또렷하게 말했는데(예: '아파트 관리비') 질문 종류가 다른 항목용이면 그 이름이 우선
  if (e0 && e0.score >= 5 && top.it.types && !top.it.types.includes(e0.type)) return entitySummary(ctx, e0);
  // '구독 서비스 뭐 있어': 날짜 없이 돈 항목(분류·고정지출·대출…)을 물으면 일정보다 그 항목
  if (top.it.id === 'schedule' && !ctx.time && e0 && ['fixed', 'category', 'loan', 'saving', 'stock', 'home', 'market'].includes(e0.type)) return entitySummary(ctx, e0);
  // '어머니 생신 언제야'처럼 일정·할일 제목을 말하며 '언제'를 물으면 그 일정
  if (!['schedule', 'tasks', 'brief'].includes(top.it.id) && e0 && ['event', 'task'].includes(e0.type) && !ctx.ents.some((e) => ['loan', 'fixed', 'saving', 'stock', 'home'].includes(e.type))) return entitySummary(ctx, e0);
  // '넷플 언제 결제돼'처럼 항목을 콕 집어 물으면 전체 일정보다 그 항목 답이 먼저
  if (['upcoming', 'remaining'].includes(top.it.id) && !ctx.time && e0 && ['fixed', 'loan', 'category'].includes(e0.type)) return entitySummary(ctx, e0);
  if (LOAN_INTENTS.includes(top.it.id) && e0 && !ctx.ents.some((e) => e.type === 'loan') && !/대출|상환|이자|원금/.test(q)) return entitySummary(ctx, e0);
  return H[top.it.id](ctx);
}

const OUT_OF_SCOPE = /날씨|기온|비와|비오|눈와|눈오|미세먼지|뉴스|로또|메뉴추천|점심추천|저녁추천|뭐먹|맛집|주가전망|코스피전망|운세/;

export const SUGGEST = [
  { label: '오늘 일정', q: '오늘 일정 뭐야?' },
  { label: '이번 주 할일', q: '이번 주 할일 뭐야?' },
  { label: '이번 달 남은 출금', q: '이번 달 남은 출금 얼마야?' },
  { label: '다음 대출 상환', q: '다음 대출 상환 언제야?' },
  { label: '총자산', q: '총자산 얼마야?' },
  { label: '고정지출 합계', q: '고정지출 얼마야?' },
  { label: '다음에 빠져나갈 돈', q: '가장 먼저 빠져나가는 고정지출 뭐야?' },
  { label: '해외주식 수익', q: '해외주식 수익 얼마야?' },
  { label: '올해 낸 이자', q: '올해 낸 이자 얼마야?' },
];

/** 가장 빠른·제일 먼저·바로 다음 … 빠져나가는/나가는/출금되는 것을 묻는지 */
export function asksNext(q) {
  const soon = /(가장|제일|젤|젤루)(빠른|빨리|먼저|가까운|임박)|다음(에|으로)?(빠져|나가|출금|결제|지출|고정지출|고정비)|곧(빠져|나가|출금|결제)|임박한|코앞/.test(q);
  const out = /빠져|나가|출금|결제|지출|고정|내야|낼/.test(q);
  return soon && out;
}

// ───── 답 만들기 ─────
const loansOf = (ctx) => {
  const picked = ctx.ents.filter((e) => e.type === 'loan');
  const top = picked.length ? picked.filter((e) => e.score === picked[0].score).map((e) => e.item) : null;
  return { list: top || (ctx.data.debts || []), picked: !!top };
};
const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dd = (n) => (n === 0 ? '오늘' : n === 1 ? '내일' : `${n}일 뒤`);
const ask1 = (label) => ({ label, q: label });
const allRecords = (ctx) => [...(ctx.data.records || []), ...scheduleRecords(ctx.data, ymd(ctx.now))];

/** 대출 한 건이 기간 안에 내는 회차들 */
function loanPaymentsIn(l, start, end, now) {
  if (l.schedule?.length) return l.schedule.filter((r) => r.date >= ymd(start) && r.date <= ymd(end)).map((r) => ({ date: toDate(r.date), amount: r.payment, principal: r.principal, interest: r.interest, n: r.n }));
  if (!l.payDay || loanBalance(l, now) <= 0) return [];
  const out = [];
  for (let d = nextDue(l.payDay, start); d && d <= end; d = nextDue(l.payDay, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1))) out.push({ date: d, amount: currentPayment(l, now), approx: true });
  return out;
}

function fixedIn(data, start, end) {
  const out = [];
  for (const f of data.fixed || []) {
    if (f.active === false) continue;
    for (let d = fixedNext(f, start); d && d <= end; d = fixedNext(f, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1))) out.push({ name: f.name, date: d, amount: Number(f.amount) || 0 });
  }
  return out;
}

/** 'N일 후 11월 19일(목)' */
function whenText(now, d) {
  const n = daysBetween(now, d);
  const head = n === 0 ? '오늘' : n === 1 ? '내일' : `${n}일 후`;
  return `${head} ${d.getMonth() + 1}월 ${d.getDate()}일(${'일월화수목금토'[d.getDay()]})`;
}

/** '초등교사노동조합'으로 / '휴대폰'으로 / '음악'로 (받침 ㄹ이거나 없으면 '로') */
function euro(name) {
  const code = String(name).trim().slice(-1).charCodeAt(0) - 0xac00;
  const jong = code >= 0 && code <= 11171 ? code % 28 : 0;
  return `'${name}'${jong && jong !== 8 ? '으로' : '로'}`;
}

const H = {
  schedule: (ctx) => scheduleAnswer(ctx),
  tasks: (ctx) => tasksAnswer(ctx),
  brief(ctx) {
    const c = { ...ctx, time: { kind: 'day', start: ctx.now, end: ctx.now, label: '오늘' } };
    return { text: `${scheduleAnswer(c).text}\n\n${tasksAnswer(c).text}` };
  },
  /** 가장 빨리 빠져나가는 고정지출(질문에 대출·상환이 없으면 고정지출만, '나갈 돈'처럼 넓게 물으면 대출 포함) */
  nextOut(ctx) {
    const onlyFixed = /고정|구독|요금|공과금|관리비/.test(ctx.q) || !/대출|상환|돈|모든|전체|아무/.test(ctx.q);
    // '다음에 결제되는 구독'처럼 분류를 말하면 그 분류만
    const cat = ctx.ents.find((e) => e.type === 'category');
    const fixed = cat ? (ctx.data.fixed || []).filter((f) => f.category === cat.name) : ctx.data.fixed;
    const list = upcoming(onlyFixed || cat ? { fixed } : ctx.data, ctx.now, cat ? 400 : 62);
    if (!list.length) return { text: onlyFixed ? '앞으로 두 달 안에 빠져나갈 고정지출이 없어요. 고정지출 탭에서 출금일을 확인해 주세요.' : '앞으로 두 달 안에 빠져나갈 돈이 없어요.' };
    const first = list.filter((u) => u.dday === list[0].dday);
    const d = first[0].date;
    const acct = (u) => (u.account ? ` (${u.account})` : '');
    const kind = (u) => (u.type === 'loan' ? '상환' : '지출');
    let text;
    if (first.length === 1) {
      const u = first[0];
      text = `${whenText(ctx.now, d)} ${euro(u.name)} ${wonExact(u.amount)} ${kind(u)} 예정이에요.${acct(u)}`;
    } else {
      text = `${whenText(ctx.now, d)}에 ${first.length}건이 빠져나갈 예정이에요. 모두 ${wonExact(first.reduce((a, u) => a + u.amount, 0))}이에요.\n${first.map((u) => `· ${euro(u.name)} ${wonExact(u.amount)}${acct(u)}`).join('\n')}`;
    }
    const after = list.find((u) => u.dday > first[0].dday);
    if (after) text += `\n그다음은 ${whenText(ctx.now, after.date)} ${euro(after.name)} ${wonExact(after.amount)}이에요.`;
    return { text, chips: [ask1('이번 달 남은 출금 얼마야?')] };
  },

  weekly(ctx) {
    // 비서는 기록을 보지 않아요: 운동 줄과 기록으로 재는 목표는 빼요
    const data = { ...ctx.data, goals: (ctx.data.goals || []).filter((g) => !RECORD_GOALS.includes(g.kind)) };
    const r = weeklyReview({ data, agenda: ctx.agenda, tasks: ctx.agenda?.tasks || [], market: ctx.market, today: ctx.now, outflows: (a, b) => outflowItems(ctx, a, b) });
    const body = r.body.split('\n').filter((l) => !l.startsWith('└ 운동')).join('\n');
    return { text: `이번 주 돌아보기예요. (일요일 저녁 8시에 알림으로도 보내 드려요)\n${body}` };
  },

  goals(ctx) {
    const all = ctx.data.goals || [];
    const goals = all.filter((g) => !RECORD_GOALS.includes(g.kind)); // 운동·독서·몸무게 목표는 기록이라 비서가 보지 않아요
    const hidden = all.length - goals.length;
    if (!goals.length && hidden) return { text: '운동·독서 같은 기록 목표는 비서가 보지 않아요. 기록 탭이나 오늘 탭의 올해 목표에서 확인해 주세요.' };
    if (!goals.length) return { text: '아직 올해 목표가 없어요. 오늘 탭 맨 아래 ‘올해 목표’에서 + 추가로 적어 두면 진행률을 알려 드릴게요.' };
    const c = { data: ctx.data, market: ctx.market, agenda: ctx.agenda, today: ctx.now };
    return { text: `${ctx.now.getFullYear()}년 목표 진행률이에요.\n${goals.map((g) => { const p = goalProgress(g, c); return `· ${g.title}: ${p.pct >= 100 ? '달성' : `${Math.floor(p.pct)}%`} (${p.text})${p.sub ? ` · ${p.sub}` : ''}`; }).join('\n')}${hidden ? '\n(운동·독서 같은 기록 목표는 비서가 보지 않아요)' : ''}` };
  },

  hello: () => ({ text: '네, 덕준님. 일정·할일·메모부터 자산·대출까지 편하게 말씀해 주세요.' }),

  help: () => ({
    text: '입력해 두신 내용으로 이런 걸 알려드릴 수 있어요.\n· 일정: 오늘·내일·요일·이번 주 일정, 일정이 언제인지\n· 일정·할일 넣기: ‘금요일 7시 헬스 넣어줘’, ‘우유 사기 할일 추가해줘’\n· 할일: 오늘·이번 주·밀린 할일\n· 총자산, 저축액, 주택 시세\n· 대출: 다음 상환일과 금액, 남은 원금, 회차, 낸 이자, 다 갚는 날\n· 고정지출: 합계, 가장 먼저 빠져나가는 것, 항목별 출금일, 분류별 합계\n· 이번 달·이번 주·내일 나갈 돈\n· 주식: 묶음별·종목별 수익, 환율과 환율 효과\n· 연도별 저축·상환 기록\n(운동·독서·일기 같은 기록은 비서가 보지 않아요. 기록 탭에서 확인해 주세요)',
    chips: SUGGEST,
  }),

  net(ctx) {
    const t = currentTotals(ctx.data, ctx.market, ctx.now);
    const ym = ymd(ctx.now).slice(0, 7);
    const snaps = ctx.data.snapshots || {};
    const prev = Object.keys(snaps).filter((k) => k < ym).sort().pop();
    const diff = prev ? t.net - snaps[prev].net : null;
    return {
      text: `총자산은 ${won(t.net)}이에요.\n저축액 ${won(t.savings + t.stocks)} + 주택 ${won(t.homes)} − 대출잔액 ${won(t.debts)}${diff != null ? `\n${Number(prev.slice(5))}월 기록보다 ${diff >= 0 ? `${won(diff)} 늘었어요` : `${won(-diff)} 줄었어요`}.` : ''}`,
      chips: [ask1('저축액 얼마야?'), ask1('대출 잔액 얼마야?')],
    };
  },

  saved(ctx) {
    const es = ctx.ents.filter((x) => x.type === 'saving');
    const top = es.filter((x) => x.score === es[0]?.score);
    if (top.length) {
      const line = (s) => `${s.name} 잔액은 ${won(s.balance)}이에요.${s.monthly ? ` 매달 ${won(s.monthly)}씩 넣고 있어요.` : ''}${s.rate ? ` (연 ${pct(s.rate)})` : ''}`;
      return { text: top.map((x) => line(x.item)).join('\n') };
    }
    const t = currentTotals(ctx.data, ctx.market, ctx.now);
    const lines = (ctx.data.savings || []).map((s) => `· ${s.name} ${won(s.balance)}`);
    return { text: `저축액은 ${won(t.savings + t.stocks)}이에요.${t.stocks ? ` (저축·현금 ${won(t.savings)} + 주식${t.stocksCovered ? ' 손익' : ''} ${won(t.stocks)})` : ''}${lines.length ? `\n${lines.join('\n')}` : ''}` };
  },

  home(ctx) {
    const homes = ctx.data.homes || [];
    if (!homes.length) return { text: '등록된 주택이 없어요. 자산 탭에서 추가하면 실거래가로 시세를 알려드릴게요.' };
    const e = ctx.ents.find((x) => x.type === 'home');
    const list = e ? [e.item] : homes;
    return {
      text: list.map((h) => {
        const mh = ctx.market.homes?.[h.id];
        const last = mh?.trades?.[0];
        const v = homeValue(h, ctx.market);
        const bought = (Number(h.purchasePrice) || 0) * ((h.share ?? 100) / 100);
        const gain = bought ? `\n구매가 ${won(bought)} 대비 ${v >= bought ? '+' : '−'}${won(Math.abs(v - bought))} (${v >= bought ? '+' : ''}${pct(((v - bought) / bought) * 100, 2)})` : '';
        return `${h.name} 시세는 ${won(v)}이에요.${mh?.basis && h.useAuto !== false ? ` (${mh.basis})` : ''}${gain}${last ? `\n가장 최근 실거래: ${last.date} ${won(last.price)}${last.floor ? ` · ${last.floor}층` : ''}` : ''}`;
      }).join('\n\n'),
    };
  },

  debtBal(ctx) {
    const { list, picked } = loansOf(ctx);
    if (!list.length) return { text: '등록된 대출이 없어요.' };
    const at = ctx.time && ctx.time.kind !== 'day' && ctx.time.end > ctx.now ? ctx.time.end : ctx.now;
    const bal = (l) => (l.schedule?.length ? scheduleBalanceAt(l.schedule, ymd(at)) : loanBalance(l, ctx.now));
    const when = at === ctx.now ? '지금' : `${ctx.time.label} 말`;
    if (list.length === 1) return { text: `${list[0].name}의 ${when} 남은 원금은 ${wonExact(bal(list[0]))}이에요.` };
    const total = list.reduce((a, l) => a + bal(l), 0);
    return { text: `${when} 대출잔액은 모두 ${won(total)}이에요.\n${list.map((l) => `· ${l.name} ${wonExact(bal(l))}`).join('\n')}`, chips: picked ? [] : list.map((l) => ask1(`${l.name} 다음 상환 언제야?`)) };
  },

  nextPay(ctx) {
    const { list } = loansOf(ctx);
    if (!list.length) return { text: '등록된 대출이 없어요.' };
    let start = ctx.now;
    let end = null;
    if (ctx.time?.kind === 'month' || ctx.time?.kind === 'year' || ctx.time?.kind === 'range' || ctx.time?.kind === 'day') {
      ({ start, end } = ctx.time);
      if (ctx.time.loose && end < ctx.now) { start = new Date(start.getFullYear() + 1, start.getMonth(), 1); end = new Date(end.getFullYear() + 1, end.getMonth() + 1, 0); }
    }
    const lines = [];
    for (const l of list) {
      if (end) {
        const ps = loanPaymentsIn(l, start, end, ctx.now);
        if (!ps.length) { lines.push(`${l.name}: ${ctx.time.label}에는 상환이 없어요${!l.schedule?.length && !l.payDay ? ' (상환일 미입력)' : ''}.`); continue; }
        for (const p of ps) lines.push({ at: p.date, text: `${l.name}: ${mdw(p.date)} ${p.approx ? '약 ' : ''}${wonExact(p.amount)}${p.principal != null ? ` (원금 ${wonExact(p.principal)} · 이자 ${wonExact(p.interest)})` : ''}` });
        continue;
      }
      if (l.schedule?.length) {
        const r = nextScheduled(l.schedule, ymd(ctx.now));
        if (!r) { lines.push({ at: Infinity, text: `${l.name}: 모두 갚았어요.` }); continue; }
        const d = toDate(r.date);
        lines.push({ at: d, text: `${l.name}: ${mdw(d)} (${dd(daysBetween(ctx.now, d))}) ${wonExact(r.payment)} · ${r.n}회차${l.account ? ` · ${l.account}` : ''}\n  원금 ${wonExact(r.principal)} · 이자 ${wonExact(r.interest)}` });
      } else if (l.payDay) {
        const d = nextDue(l.payDay, ctx.now);
        lines.push({ at: d, text: `${l.name}: ${mdw(d)} (${dd(daysBetween(ctx.now, d))}) ${wonExact(currentPayment(l, ctx.now))}${l.account ? ` · ${l.account}` : ''}` });
      } else lines.push({ at: Infinity, text: `${l.name}: 이번 달 약 ${wonExact(currentPayment(l, ctx.now))} (상환일을 넣으면 날짜도 알려드려요)` });
    }
    // 가까운 날짜부터
    const out = lines.map((x) => (typeof x === 'string' ? { at: 0, text: x } : x)).sort((a, b) => a.at - b.at).map((x) => x.text);
    const sum = end ? list.flatMap((l) => loanPaymentsIn(l, start, end, ctx.now)).reduce((a, p) => a + p.amount, 0) : 0;
    return { text: `${end && list.length > 1 && sum ? `${ctx.time.label} 대출 상환은 모두 ${wonExact(sum)}이에요.\n` : ''}${out.join('\n')}` };
  },

  count(ctx) {
    const { list } = loansOf(ctx);
    const withSch = list.filter((l) => l.schedule?.length);
    if (!withSch.length) return { text: '회차는 상환스케줄을 불러온 대출만 알 수 있어요. 부채 탭에서 대출을 열고 상환스케줄 파일을 불러와 주세요.' };
    return { text: withSch.map((l) => { const paid = paidRows(l.schedule, ymd(ctx.now)).length; return `${l.name}: ${l.schedule.length}회 중 ${paid}회 냈어요. ${l.schedule.length - paid}회 남았어요.`; }).join('\n') };
  },

  interest(ctx) {
    // '다음/이번 달 이자'처럼 앞으로 낼 이자를 물으면 상환 답으로
    if (/다음|이번달|낼|내야/.test(ctx.q) && !/낸이자|냈/.test(ctx.q)) return H.nextPay(ctx);
    return paidSummary(ctx, 'interest');
  },

  principalPaid: (ctx) => paidSummary(ctx, 'principal'),

  payoff(ctx) {
    const { list } = loansOf(ctx);
    if (!list.length) return { text: '등록된 대출이 없어요.' };
    return {
      text: list.map((l) => {
        if (l.schedule?.length) {
          const last = l.schedule.at(-1);
          const left = l.schedule.length - paidRows(l.schedule, ymd(ctx.now)).length;
          return `${l.name}: ${mdw(toDate(last.date))}에 마지막 ${last.n}회차를 내면 다 갚아요. (${left}회 남음)`;
        }
        return l.maturity ? `${l.name}: 만기는 ${l.maturity.slice(0, 4)}년 ${Number(l.maturity.slice(5))}월이에요.` : `${l.name}: 만기가 입력되지 않았어요.`;
      }).join('\n'),
    };
  },

  fixedTotal(ctx) {
    const fixed = ctx.data.fixed || [];
    if (!fixed.length) return { text: '등록된 고정지출이 없어요. 고정지출 탭에서 추가해 주세요.' };
    const cat = ctx.ents.find((e) => e.type === 'category');
    const item = ctx.ents.find((e) => e.type === 'fixed');
    if (item && (!cat || item.score >= cat.score)) return entitySummary(ctx, item);
    if (cat?.name === '구독') {
      const sub = subsSummary(fixed, ctx.now);
      const yearOnly = /1년|일년|연간|한해|년에/.test(ctx.q);
      const head = yearOnly ? `구독료는 1년에 ${wonExact(sub.yearly)}이에요. (한 달에 약 ${wonExact(sub.monthly)})` : `구독은 ${sub.count}개, 한 달에 ${wonExact(sub.monthly)}이에요. (1년 ${wonExact(sub.yearly)})`;
      return { text: `${head}${sub.paused ? ` 멈춘 구독 ${sub.paused}개는 뺐어요.` : ''}\n${sub.list.filter((f) => f.next).map((f) => `· ${f.name} ${wonExact(f.amount)} (${cycleLabel(f)}) · 다음 ${mdw(f.next)}`).join('\n')}` };
    }
    if (cat) {
      const fs = fixed.filter((f) => f.category === cat.name && f.active !== false);
      if (fs.length === 1) return entitySummary(ctx, { type: 'fixed', item: fs[0], name: fs[0].name });
      return { text: `${cat.name} 고정지출은 매달 ${wonExact(Math.round(fs.reduce((a, f) => a + monthlyAmount(f), 0)))}이에요.\n${fs.map((f) => `· ${f.name} ${wonExact(f.amount)} (${cycleLabel(f)})`).join('\n')}` };
    }
    const s = fixedSummary(fixed, ctx.now);
    return {
      text: `매달 고정지출은 ${wonExact(s.total)}이에요. (${s.count}건)\n${s.categories.map((c) => `· ${c.name} ${wonExact(c.amount)}`).join('\n')}`,
      chips: [ask1('이번 달 남은 출금 얼마야?')],
    };
  },

  remaining(ctx) {
    const end = new Date(ctx.now.getFullYear(), ctx.now.getMonth() + 1, 0);
    return outflow(ctx, ctx.now, end, `${ctx.now.getMonth() + 1}월에 남은 출금`);
  },

  upcoming(ctx) {
    if (ctx.time) {
      let { start, end } = ctx.time;
      if (start < ctx.now && end >= ctx.now) start = ctx.now;
      if (ctx.time.loose && end < ctx.now) { start = new Date(start.getFullYear() + 1, start.getMonth(), 1); end = new Date(end.getFullYear() + 1, end.getMonth() + 1, 0); }
      return outflow(ctx, start, end, `${ctx.time.label} 나갈 돈`);
    }
    return outflow(ctx, ctx.now, new Date(ctx.now.getFullYear(), ctx.now.getMonth(), ctx.now.getDate() + 13), '앞으로 2주 동안 나갈 돈');
  },

  stocks(ctx) {
    const st = ctx.ents.find((e) => e.type === 'stock');
    if (st) return entitySummary(ctx, st);
    const mk = ctx.ents.find((e) => e.type === 'market');
    const all = ctx.data.stocks || [];
    if (!all.length) return { text: '등록된 주식이 없어요. 자산 탭에서 종목을 추가해 주세요.' };
    const groups = mk ? [[mk.key, mk.name]] : [['kr', '국내주식'], ['us', '해외주식'], ['pension', '연금저축']];
    const lines = [];
    let total = 0;
    for (const [k, name] of groups) {
      const ds = all.filter((s) => stockMarket(s) === k).map((s) => stockDetail(s, ctx.market));
      if (!ds.length) { if (mk) lines.push(`${name}에 등록된 종목이 없어요.`); continue; }
      const val = ds.reduce((a, x) => a + x.valueKrw, 0);
      total += val;
      const withCost = ds.filter((x) => x.costKrw);
      const cost = withCost.reduce((a, x) => a + x.costKrw, 0);
      const profit = withCost.reduce((a, x) => a + x.profitKrw, 0);
      const fxEff = ds.reduce((a, x) => a + (x.fxEffect || 0), 0);
      lines.push(`${name}: 평가 ${won(val)}${cost ? ` · 수익 ${profit >= 0 ? '+' : '−'}${won(Math.abs(profit))} (${profit >= 0 ? '+' : ''}${pct((profit / cost) * 100)})` : ''}${k === 'us' && fxEff ? `\n  그중 환율 효과 ${fxEff >= 0 ? '+' : '−'}${won(Math.abs(fxEff))}` : ''}`);
    }
    let head = '';
    if (!mk) {
      const ds = all.filter((s) => Number(s.qty) > 0).map((s) => stockDetail(s, ctx.market)).filter((x) => x.costKrw);
      const cost = ds.reduce((a, x) => a + x.costKrw, 0);
      const profit = ds.reduce((a, x) => a + x.valueKrw - x.costKrw, 0);
      head = `주식 평가금액은 모두 ${won(total)}이에요.${cost ? ` 손익 ${profit >= 0 ? '+' : '−'}${won(Math.abs(profit))} (${profit >= 0 ? '+' : ''}${pct((profit / cost) * 100, 2)})` : ''}\n`;
    }
    return { text: `${head}${lines.join('\n')}` };
  },

  fx(ctx) {
    const usd = ctx.market.fx?.USD;
    const ds = (ctx.data.stocks || []).map((s) => stockDetail(s, ctx.market)).filter((x) => x.fxEffect != null);
    const eff = ds.reduce((a, x) => a + x.fxEffect, 0);
    const buy = ds.length ? ds.reduce((a, x) => a + x.cost * x.buyFx, 0) / ds.reduce((a, x) => a + x.cost, 0) : null;
    if (!usd) return { text: '아직 환율 정보가 없어요. 매일 아침 자동으로 받아오거나, 자산 → 해외주식의 달러 환율에서 직접 넣을 수 있어요.' };
    return { text: `지금 환율은 1달러 ${wonExact(usd)}이에요.${buy ? `\n해외주식 평균 매입 환율은 ${wonExact(buy)}이라서, 환율 효과는 ${이에요(`${eff >= 0 ? '+' : '−'}${won(Math.abs(eff))}`)}.` : ''}` };
  },

  savingRec(ctx) {
    const year = String(ctx.time?.year || ctx.time?.start?.getFullYear() || ctx.now.getFullYear());
    const recs = (ctx.data.records || []).filter((r) => r.type === 'saving');
    if (ctx.time?.kind === 'month') {
      const ym = ymd(ctx.time.start).slice(0, 7);
      const sum = recs.filter((r) => r.date.startsWith(ym)).reduce((a, r) => a + (Number(r.amount) || 0), 0);
      return { text: `${ctx.time.label}에 저축한 금액은 ${won(sum)}이에요.` };
    }
    const y = yearlySummary(recs).find((x) => x.year === year);
    return { text: `${year}년에 저축한 금액은 ${won(y?.saving || 0)}이에요.${y ? ` (기록 ${y.count}건)` : ''}` };
  },
};

// 답마다 어느 답인지 표시 (안쪽에서 다른 답으로 넘기면 그쪽 표시가 남아요)
for (const k of Object.keys(H)) { const f = H[k]; H[k] = (ctx) => ({ via: k, ...f(ctx) }); }

/** 낸 이자·갚은 원금 합계 (기간 기본: 올해) */
function paidSummary(ctx, field) {
  const { list, picked } = loansOf(ctx);
  const ids = new Set(list.map((l) => l.id));
  let recs = allRecords(ctx).filter((r) => r.type === 'repayment' && ids.has(r.targetId));
  let label = `${ctx.now.getFullYear()}년`;
  if (ctx.time?.kind === 'year') { recs = recs.filter((r) => r.date.startsWith(`${ctx.time.year}-`)); label = ctx.time.label; }
  else if (ctx.time?.kind === 'month') { const ym = ymd(ctx.time.start).slice(0, 7); recs = recs.filter((r) => r.date.startsWith(ym)); label = ctx.time.label; }
  else if (/지금까지|전체|총|누적/.test(ctx.q)) label = '지금까지';
  else recs = recs.filter((r) => r.date.startsWith(`${ctx.now.getFullYear()}-`));
  const key = field === 'interest' ? 'interest' : 'amount';
  const sum = recs.reduce((a, r) => a + (Number(r[key]) || 0), 0);
  const what = field === 'interest' ? '낸 이자' : '갚은 원금';
  return { text: `${label} ${picked && list.length === 1 ? `${list[0].name}에 ` : ''}${what}는 ${wonExact(sum)}이에요.${recs.length ? ` (${recs.length}회)` : ''}`, chips: [ask1(`${label === '지금까지' ? '올해' : '지금까지'} ${what} 얼마야?`)] };
}

/** 기간 안에 나갈 돈 목록: 고정지출 + 대출 상환 */
function outflowItems(ctx, start, end) {
  return [
    ...fixedIn(ctx.data, start, end),
    ...(ctx.data.debts || []).flatMap((l) => loanPaymentsIn(l, start, end, ctx.now).map((p) => ({ name: l.name, date: p.date, amount: p.amount, loan: true }))),
  ].sort((a, b) => a.date - b.date);
}

/** 달력용: 기간 안의 고정지출·대출 상환 [{name, date, amount, loan}] */
export const outflowsBetween = (data, start, end, now = new Date()) => outflowItems({ data, now: dateOnly(now) }, start, end);

/** 기간 안에 나갈 돈: 고정지출 + 대출 상환 */
function outflow(ctx, start, end, label) {
  const items = outflowItems(ctx, start, end);
  if (!items.length) return { text: `${label}${josa(label, '이', '가')} 없어요.` };
  const sum = items.reduce((a, x) => a + x.amount, 0);
  return { text: `${은(label)} ${wonExact(sum)}이에요. (${items.length}건)\n${items.slice(0, 12).map((x) => `· ${x.date.getMonth() + 1}/${x.date.getDate()} ${x.name} ${wonExact(x.amount)}`).join('\n')}${items.length > 12 ? `\n· 그 밖에 ${items.length - 12}건` : ''}` };
}

/** 항목 이름만 말했을 때 그 항목 요약 */
function entitySummary(ctx, e) {
  const { data, market, now } = ctx;
  if (e.type === 'loan') return H.nextPay({ ...ctx, ents: [e] });
  if (e.type === 'saving') return H.saved({ ...ctx, ents: [e] });
  if (e.type === 'home') return H.home({ ...ctx, ents: [e] });
  if (e.type === 'market') return H.stocks({ ...ctx, ents: [e] });
  if (e.type === 'category') return H.fixedTotal({ ...ctx, ents: [e] });
  if (e.type === 'cal' || e.type === 'partner') return H.schedule(ctx);
  if (e.type === 'event') return { via: 'eventWhen', ...eventWhen(ctx, e.name) };
  if (e.type === 'task') {
    const t = e.item;
    if (t.done) return { via: 'task', text: `‘${t.title}’${josa(t.title, '은', '는')} 이미 완료했어요.` };
    return { via: 'task', text: t.due ? `‘${t.title}’ 마감은 ${mdw(fromKey(t.due))}, ${이에요(dueLabel(t.due, ymd(now)))}.` : `‘${t.title}’${josa(t.title, '은', '는')} 날짜 없이 적어 둔 할일이에요.` };
  }
  if (e.type === 'fixed') {
    const f = e.item;
    const d = fixedNext(f, now);
    return { via: 'fixed', text: `${은(f.name)} ${cycleLabel(f)}에 ${wonExact(f.amount)} 나가요.${f.account ? ` (${f.account})` : ''}${f.active === false ? '\n지금은 멈춤으로 되어 있어요.' : d ? `\n다음 출금은 ${mdw(d)}, ${이에요(dd(daysBetween(now, d)))}.` : ''}` };
  }
  if (e.type === 'stock') {
    const s = e.item;
    const x = stockDetail(s, market);
    const usd = (n) => `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
    const lines = [`${s.name}: ${Number(s.qty || 0).toLocaleString()}주, 평가 ${won(x.valueKrw)}${x.cur === 'USD' ? ` (${usd(x.value)})` : ''}`];
    if (x.ret != null && x.cur === 'USD') lines.push(`달러 기준 ${x.ret >= 0 ? '+' : ''}${pct(x.ret)}`);
    if (x.profitKrw != null) lines.push(`원화 수익 ${x.profitKrw >= 0 ? '+' : '−'}${won(Math.abs(x.profitKrw))} (${x.retKrw >= 0 ? '+' : ''}${pct(x.retKrw)})`);
    if (x.fxEffect != null) lines.push(`주가 효과 ${x.priceEffect >= 0 ? '+' : '−'}${won(Math.abs(x.priceEffect))} · 환율 효과 ${x.fxEffect >= 0 ? '+' : '−'}${won(Math.abs(x.fxEffect))} (매입 환율 ${wonExact(x.buyFx)})`);
    if (x.profitKrw == null && x.ret == null) lines.push('평균 매수가를 넣으면 수익도 알려드릴게요.');
    return { via: 'stock', text: lines.join('\n') };
  }
  return { text: `${e.name}에 대해 무엇이 궁금하세요?` };
}

// ───── 일정·할일 ─────
const NOT_LINKED = '구글 캘린더가 아직 연결되지 않았어요. 설정 → 구글 캘린더에서 연결하면 일정도 알려드릴게요.';
/** 구글 캘린더 일정을 받아 둔 상태인지 (할일은 차곡차곡에 있어서 연결과 상관없어요) */
const linked = (ctx) => !!ctx.agenda && ctx.agenda.linked !== false;
const shortDay = (d) => `${d.getMonth() + 1}/${d.getDate()} (${'일월화수목금토'[d.getDay()]})`;
const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** 묻는 기간 (기본: 오늘). 지난 기간이면 오늘부터 */
function askRange(ctx, def = 'today') {
  const t = ctx.time;
  if (!t) return def === 'week' ? { start: ctx.now, end: addD(ctx.now, 6 - ((ctx.now.getDay() + 6) % 7)), label: '이번 주' } : { start: ctx.now, end: ctx.now, label: '오늘' };
  let { start, end } = t;
  if (t.loose && end < ctx.now) { start = new Date(start.getFullYear() + 1, start.getMonth(), 1); end = new Date(end.getFullYear() + 1, end.getMonth() + 1, 0); }
  const label = t.label || '그때';
  if (t.kind !== 'day' && start < ctx.now && end >= ctx.now) start = ctx.now;
  return { start, end, label };
}

function scheduleAnswer(ctx) {
  const { start, end, label } = askRange(ctx);
  const one = ymd(start) === ymd(end);
  const money = outflowItems(ctx, start, end);
  const moneyText = money.length ? `\n나갈 돈: ${money.map((x) => `${one ? '' : `${x.date.getMonth() + 1}/${x.date.getDate()} `}${x.name} ${wonExact(x.amount)}`).join(', ')}` : '';
  if (!linked(ctx)) return { text: `${NOT_LINKED}${moneyText ? `\n${label}${moneyText}` : ''}` };
  let events = ctx.agenda.events;
  const cal = ctx.ents.find((e) => e.type === 'cal');
  const partner = ctx.ents.some((e) => e.type === 'partner');
  if (cal) events = events.filter((e) => e.calName === cal.name);
  if (partner) events = events.filter((e) => e.partner);
  const what = cal ? `${cal.name} 일정` : partner ? '반려자 일정' : '일정';
  // 제목을 콕 집었는데 기간을 말하지 않았으면 그 일정이 언제인지
  const ev = ctx.ents.find((e) => e.type === 'event');
  if (ev && !ctx.time && /언제|몇시|며칠|몇일/.test(ctx.q) && (!cal || ev.item.calName === cal.name) && !partner) return { via: 'eventWhen', ...eventWhen(ctx, ev.name) };
  if (ev && !ctx.time && !cal && !partner) return { via: 'eventWhen', ...eventWhen(ctx, ev.name) };
  // '연말정산 일정 찾아줘': 제목을 다 말하지 않아도, 말한 낱말이 들어간 일정을 찾아요
  const word = !ctx.time && !cal && !partner ? searchWord(ctx.raw) : '';
  if (word) return { via: 'eventFind', ...eventFind(ctx, word) };
  const lines = [];
  for (let d = start; d <= end && lines.length < 40; d = addD(d, 1)) {
    const key = ymd(d);
    for (const e of eventsOn(events, key)) {
      if (!one && e.startKey < key && key !== ymd(start)) continue; // 여러 날 일정은 첫날만
      const when = e.allDay ? '종일' : e.startKey < key ? '계속' : e.time;
      lines.push(`· ${one ? '' : `${shortDay(d)} `}${when} ${e.title}${e.partner && !partner ? ' (반려자)' : ''}`);
    }
  }
  const beyond = ctx.agenda.until && ymd(end) > ctx.agenda.until ? `\n(앱에 받아 둔 일정은 ${shortDay(fromKey(ctx.agenda.until))}까지예요. 앱을 열면 새로 받아요.)` : '';
  if (!lines.length) {
    const next = ctx.time ? null : events.filter((e) => e.startKey > ymd(end)).sort((a, b) => a.startKey.localeCompare(b.startKey) || a.time.localeCompare(b.time))[0];
    return { text: `${은(label)} ${what}${josa(what, '이', '가')} 없어요.${next ? `\n다음 ${what}은 ${mdw(fromKey(next.startKey))} ${next.allDay ? '' : `${next.time} `}‘${next.title}’이에요.` : ''}${moneyText}${beyond}`, chips: one && label === '오늘' ? [ask1('내일 일정 뭐야?')] : [] };
  }
  return { text: `${label} ${what}${lines.length > 1 ? `은 ${lines.length}개예요` : '이에요'}.\n${lines.join('\n')}${moneyText}${beyond}`, chips: label === '오늘' ? [ask1('오늘 할일 뭐야?')] : [] };
}

/** '연말정산 일정 찾아줘', '회의 언제야' → '연말정산' (찾는 말이 없거나 남는 낱말이 없으면 '') */
const FIND_RE = /찾아|찾기|검색|언제/;
export function searchWord(raw) {
  const s = String(raw || '');
  if (!FIND_RE.test(s)) return '';
  const w = s
    .replace(/(찾아\s*(줘|주세요|줄래|봐|볼래)?|찾기|검색\s*(해\s*(줘|주세요|줄래)?)?|언제\s*(야|예요|에요|지|였지|였어|있어|해)?)/g, ' ')
    .replace(/(일정|약속|스케줄|캘린더)(이|가|은|는|을|를|에서|중에)?/g, ' ')
    .replace(/\b(좀|내|나의|제|혹시|다음|앞으로|있는|잡힌)\b/g, ' ')
    .replace(/[?!.~,]/g, ' ')
    .replace(/(이|가|은|는|을|를)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return norm(w).length >= 2 ? w : '';
}

/** 제목에 낱말이 들어간 일정: 앞으로의 것 먼저(가까운 순), 지난 건 최근 것 몇 개 */
function eventFind(ctx, word) {
  if (!linked(ctx)) return { text: NOT_LINKED };
  const w = norm(word);
  const today = ymd(ctx.now);
  const hits = ctx.agenda.events.filter((e) => norm(e.title).includes(w));
  const seen = new Set();
  const uniq = hits.filter((e) => { const k = `${e.title}|${e.startKey}|${e.time}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const next = uniq.filter((e) => e.endKey >= today).sort((a, b) => a.startKey.localeCompare(b.startKey) || a.time.localeCompare(b.time)).slice(0, 8);
  const past = uniq.filter((e) => e.endKey < today).sort((a, b) => b.startKey.localeCompare(a.startKey)).slice(0, 3);
  const line = (e) => `· ${mdw(fromKey(e.startKey))}${e.endKey !== e.startKey ? `~${mdw(fromKey(e.endKey))}` : ''}${e.allDay ? '' : ` ${e.time}`} ${e.title}${e.partner ? ' (반려자)' : ''}`;
  const tasks = (ctx.agenda.tasks || []).filter((t) => norm(t.title).includes(w)).slice(0, 3);
  const taskText = tasks.length ? `\n할일에는 ${tasks.map((t) => `‘${t.title}’${t.done ? '(완료)' : t.due ? `(${dueLabel(t.due, today)})` : ''}`).join(', ')}${josa(tasks.at(-1).title, '이', '가')} 있어요.` : '';
  const range = ctx.agenda.until ? `\n(앱에 받아 둔 일정은 ${shortDay(fromKey(ctx.agenda.until))}까지예요.)` : '';
  if (!next.length && !past.length) return { text: `‘${word}’${josa(word, '이', '가')} 들어간 일정은 없어요.${taskText}${range}` };
  return { text: `‘${word}’${josa(word, '이', '가')} 들어간 일정이에요.${next.length ? `\n${next.map(line).join('\n')}` : '\n앞으로 잡힌 건 없어요.'}${past.length ? `\n지난 일정: ${past.map((e) => `${mdw(fromKey(e.startKey))} ${e.title}`).join(', ')}` : ''}${taskText}` };
}

/** 이 제목의 일정이 언제인지 (가장 가까운 앞으로의 것) */
function eventWhen(ctx, title) {
  if (!linked(ctx)) return { text: NOT_LINKED };
  const today = ymd(ctx.now);
  const list = ctx.agenda.events.filter((e) => e.title === title).sort((a, b) => a.startKey.localeCompare(b.startKey));
  const e = list.find((x) => x.endKey >= today) || list.at(-1);
  if (!e) return { text: `‘${title}’ 일정을 찾지 못했어요.` };
  const d = fromKey(e.startKey);
  const n = daysBetween(ctx.now, d);
  const rel = n === 0 ? '오늘' : n === 1 ? '내일' : n > 0 ? `${n}일 뒤` : `${-n}일 전`;
  const span = e.endKey !== e.startKey ? `~${mdw(fromKey(e.endKey))}` : '';
  return { text: `‘${e.title}’${josa(e.title, '은', '는')} ${mdw(d)}${span}${e.allDay ? '' : ` ${e.time}`}, ${이에요(rel)}. (${e.calName})` };
}

function tasksAnswer(ctx) {
  if (!ctx.agenda) return { text: '할일을 아직 불러오지 못했어요.' };
  const today = ymd(ctx.now);
  const g = groupTasks(ctx.agenda.tasks, today);
  const t1 = (t) => `· ${t.title}${t.due && t.due < today ? ` (${dueLabel(t.due, today)})` : ''}`;
  const tk = ctx.ents.find((e) => e.type === 'task');
  if (tk && !ctx.time) return entitySummary(ctx, tk);
  if (/끝낸|완료한|끝냈|했던/.test(ctx.q)) {
    const done = g.done.slice(0, 8);
    return { text: done.length ? `최근에 끝낸 일이에요.\n${done.map((t) => `· ${t.title}${t.completedAt ? ` (${Number(t.completedAt.slice(5, 7))}/${Number(t.completedAt.slice(8))})` : ''}`).join('\n')}` : '최근 30일 동안 완료한 할일이 없어요.' };
  }
  if (/밀린|못한|안한|지난|놓친/.test(ctx.q)) {
    return { text: g.overdue.length ? `마감이 지난 할일이 ${g.overdue.length}개예요.\n${g.overdue.map(t1).join('\n')}` : '마감이 지난 할일은 없어요.' };
  }
  const { start, end, label } = askRange(ctx, /이번주|금주|다음주|담주|이번달|다음달/.test(ctx.q) ? 'week' : 'today');
  const s = ymd(start);
  const e = ymd(end);
  const open = ctx.agenda.tasks.filter((t) => !t.done && t.due && t.due >= s && t.due <= e).sort((a, b) => a.due.localeCompare(b.due) || (a.time || '99').localeCompare(b.time || '99'));
  const isToday = s === today && e === today;
  const one = s === e;
  const lines = open.map((t) => `· ${one ? '' : `${shortDay(fromKey(t.due))} `}${t.time ? `${t.time} ` : ''}${t.title}`);
  const late = isToday && g.overdue.length ? `\n지난 할일도 ${g.overdue.length}개 있어요.\n${g.overdue.map(t1).join('\n')}` : '';
  const nodate = isToday && !open.length && !g.overdue.length && g.nodate.length ? `\n날짜 없이 적어 둔 할일은 ${g.nodate.length}개 있어요.` : '';
  if (!open.length) return { text: `${label} 마감인 할일은 없어요.${late}${nodate}` };
  return { text: `${label} 할일은 ${open.length}개예요.\n${lines.join('\n')}${late}` };
}

// ───── 예·적금 ─────
function depositAnswer(ctx, x) {
  const e = maturityEstimate(x);
  const now = ymd(ctx.now);
  const saved = depositTotal(x, ctx.data.records, now);
  const head = `${x.name}${josa(x.name, '은', '는')} ${x.type || '적금'}${x.rate ? `, 연 ${pct(x.rate)}` : ''}이에요. 지금까지 ${won(saved)} 쌓였어요.`;
  if (!e) return { text: `${head}\n만기 예상은 가입일·만기일·금액이 있어야 계산할 수 있어요. 자산 탭 예·적금에서 이 상품을 눌러 채워 주세요.` };
  const left = x.maturity ? daysBetween(ctx.now, toDate(x.maturity)) : null;
  return {
    text: `${head}\n· 만기: ${x.maturity.slice(0, 4) !== String(ctx.now.getFullYear()) ? `${x.maturity.slice(0, 4)}년 ` : ''}${mdw(toDate(x.maturity))}${left != null ? ` (${left > 0 ? `${left}일 남음` : left === 0 ? '오늘' : '지남'})` : ''}\n· 예상 이자: ${won(e.interest)}${x.taxFree ? ' (비과세)' : `, 세금 ${won(e.tax)} 빼면 ${won(e.interest - e.tax)}`}\n· 예상 만기액: ${won(e.total)} (원금 ${won(e.principal)})${x.type !== '예금' ? `\n매달 ${won(x.amount)}씩 ${e.months}개월 넣는다고 보고 계산했어요.` : ''}`,
  };
}

// ───── 일정·할일 넣기 ─────
/**
 * '12월 15일 일람표 제출, 21일 통지표 제출': 날짜가 따로 붙은 할일 여러 개를 나눠요.
 * 나눈 조각마다 제목과 날짜가 다 있어야 나눠요 ('매주 월, 목요일 분리수거'는 하나).
 * '21일'처럼 날만 쓰면 앞 조각의 달을 이어받아요.
 */
export function splitTasks(body, now) {
  const parts = String(body).split(/\s*(?:,|，|、|;|그리고|및)\s*/).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const out = [];
  let prev = null;
  for (const part of parts) {
    let text = part;
    const dayOnly = text.match(/^(\d{1,2})일(?!\s*(?:뒤|후|동안|간))/);
    if (dayOnly && prev && !/\d{1,2}월/.test(text)) {
      const [y, m] = prev.split('-').map(Number);
      const d = Number(dayOnly[1]);
      const pd = Number(prev.slice(8));
      const t = d >= pd ? new Date(y, m - 1, d) : new Date(y, m, d);
      text = `${t.getMonth() + 1}월 ${text}`;
    }
    const p = parseQuickTask(text, now);
    if (!p.title || !p.due) return null;
    out.push(p);
    prev = p.due;
  }
  return out;
}

/**
 * 날짜 없이 할일 여러 개: '생기부 마무리 할일 추가하고 일람표 출력 할일 추가해줘', 'A, B 할일 추가', 'A 할일, B 할일 추가',
 * '생기부 마무리 할일 추가, 일람표 출력 할일 추가', '생기부 마무리, 일람표 출력 할일 각각 추가해줘'
 * 한 번 말한 날짜는 함께 써요 ('A, B 할일 금요일까지 각각 추가'). 날짜가 없으면 오늘.
 */
const EACH_RE = /\s*(각각|따로따로|따로|둘\s*다|셋\s*다|모두|전부)\s*/g;
const TASK_CMD_SPLIT = /(?:을|를)?\s*(?:할일|할 일|투두)\s*(?:을|를|으로|로|에)?\s*(?:좀\s*)?(?:추가|넣어|넣기|등록|만들어|생성)(?:하고|하구|해주고|해 주고|해주세요|해줘|해|하|줘|주세요|요|좀|\s|[,.，、!~])*/g;
export function splitPlainTasks(raw, now) {
  const s = String(raw).trim();
  let pieces = s.split(TASK_CMD_SPLIT).map((x) => x.replace(/^\s*(그리고|또|및)\s*/, '').replace(/[,.，、\s]+$/, '').trim()).filter(Boolean);
  if (pieces.length < 2) {
    // 'A, B 할일 추가', 'A 할일, B 할일 추가': 쉼표로 나열하면 각각의 할일로
    EACH_RE.lastIndex = 0;
    pieces = stripCommand(s.replace(EACH_RE, ' ')).split(/\s*(?:,|，|、|;|그리고|및)\s*/).map((x) => x.trim()).filter(Boolean);
    if (pieces.length < 2) return null;
  }
  EACH_RE.lastIndex = 0;
  const parsed = pieces.map((x) => parseQuickTask(x.replace(EACH_RE, ' ').replace(/\s*(할일|할 일|투두)\s*/g, ' ').trim(), now));
  if (parsed.some((p) => !p.title || norm(p.title).length < 2)) return null;
  const shared = parsed.find((p) => p.due)?.due || ymd(now);
  return parsed.map((p) => ({ ...p, due: p.due || shared }));
}

// ───── 일정·할일 넣기 (명령) ─────
const ADD_RE = /(추가|넣어|넣기|넣자|잡아줘|잡아줄|잡자|등록|저장해줘|적어줘|기록해줘|메모해줘|입력|기입|써줘|써놔|써둬|만들어줘|생성)/;
const CMD_RE = /\s*(을|를)?\s*(일정|할일|할 일|약속|스케줄|투두)?\s*(을|를|으로|로|에)?\s*(캘린더|구글|달력|목록)?(에|에다)?\s*(좀\s*)?(추가|넣어|넣기|넣자|잡아|잡자|등록|저장|적어|기록|메모|입력|기입|써|만들어|생성)(해|하|줘|줄래|주세요|줘요|주라|요|좀|놔|둬|\s)*/;

/**
 * 질문에서 넣을 내용만: '내일 3시 상담 일정 잡아 줘' → '내일 3시 상담'
 * 명령 뒤에 덧붙인 말도 살려요: '보고서 할일 추가 11월 17일까지' → '보고서 11월 17일까지'
 */
export function stripCommand(raw) {
  const s = String(raw).trim().replace(/^(일정|할일|할 일|투두)(에|으로|로)?\s+/, '');
  // 명령 말은 맨 뒤의 것: '성적 입력 할일 추가해줘'의 '입력'은 제목이에요
  const all = [...s.matchAll(new RegExp(CMD_RE.source, 'g'))];
  const m = all.at(-1);
  // '이천도자예술마을 일정 추가': 마을·가을·노을·고을의 '을'은 조사가 아니라 낱말의 끝이에요
  const keepJosa = m && m[1] === '을' && /(마|가|노|고)$/.test(s.slice(0, m.index));
  const cut = m ? (keepJosa ? m.index + m[0].indexOf(m[1]) + m[1].length : m.index) : 0;
  const out = m ? `${s.slice(0, cut)} ${s.slice(m.index + m[0].length)}` : s;
  return out.replace(/[.!?~]+\s*$/, '').replace(/\s+/g, ' ').trim();
}

function addAnswer(ctx, now) {
  if (!ctx.agenda) return { text: NOT_LINKED };
  const isTask = /할일|투두|todo|해야/.test(ctx.q);
  if (!isTask && !linked(ctx)) return { text: NOT_LINKED };
  const body = stripCommand(ctx.raw);
  if (isTask) {
    const many = splitTasks(body, now) || splitPlainTasks(ctx.raw, now);
    if (many) {
      const items = many.map((x) => ({ kind: 'task', title: x.title, due: x.due, ...(x.time ? { time: x.time } : {}), ...(x.repeat ? { repeat: x.repeat } : {}) }));
      return { text: `할일 ${items.length}개를 넣을까요?\n${items.map((x) => `· ${x.title} (${mdw(fromKey(x.due))}${x.time ? ` ${x.time}` : ''}까지)`).join('\n')}`, action: { kind: 'tasks', items } };
    }
    const p = parseQuickTask(body, now);
    const assumed = !!p.repeat?.assumed;
    if (assumed) delete p.repeat.assumed;
    const { title, repeat, time } = p;
    if (!title) return { text: '어떤 할일을 넣을까요? 예: ‘금요일까지 보고서 할일 추가해줘’' };
    const due = p.due || ymd(ctx.now); // 날짜를 말하지 않으면 오늘 할일로
    return {
      text: `이 할일을 넣을까요?\n· ${title} (${mdw(fromKey(due))}${time ? ` ${time}` : ''}${repeat ? '' : '까지'})${repeat ? `\n· 반복: ${repeatLabel(repeat, due)} (끝내면 다음 차례를 만들어요)${assumed ? '\n주기를 말씀하지 않아서 매일 반복으로 넣을게요.' : ''}` : ''}${time ? '\n· 30분 전에 알려 드려요' : ''}${p.due ? '' : '\n날짜를 말씀하지 않아서 오늘 할일로 넣을게요.'}`,
      action: { kind: 'task', title, due, ...(time ? { time } : {}), ...(repeat ? { repeat } : {}) },
    };
  }
  const p = parseEventInput(body, now, ctx.agenda.calendars || [], ctx.agenda.keywords || []);
  if (!p.title) return { text: '어떤 일정을 넣을까요? 예: ‘금요일 7시 헬스 넣어줘’' };
  const ev = { ...p, date: p.date || ymd(ctx.now) };
  const want = p.calName;
  const cal = (ctx.agenda.calendars || []).find((c) => c.name.toLowerCase() === want.toLowerCase());
  return {
    text: `이 일정을 넣을까요?\n· ${eventLine(ev)}${p.location ? `\n· 장소: ${p.location}` : ''}${p.repeat ? `\n· 반복: ${repeatLabel(p.repeat, ev.date)}` : ''}\n· 캘린더: ${cal?.name || want}${p.date ? '' : '\n날짜를 말씀하지 않아서 오늘로 넣을게요.'}${p.allDay ? '\n시간을 말씀하지 않아서 종일 일정이에요.' : ''}`,
    action: { kind: 'event', ev: { ...ev, calName: cal?.name || want } },
  };
}

/** 날짜 + 할 거리만 말했을 때: 일정으로 넣을지 할일로 넣을지 고르게 해요 */
const ASKING = /뭐|무슨|무엇|언제|있어|있나|있니|있지|없어|몇|얼마|어때|알려|보여|일정|할일|스케줄|약속|\?/;
function chooseKind(ctx) {
  const body = stripCommand(ctx.raw);
  const { title } = parseEventInput(body, ctx.now, ctx.agenda.calendars || [], ctx.agenda.keywords || []);
  if (!title || norm(title).length < 2 || ASKING.test(title) || ASKING.test(ctx.raw)) return null;
  const base = String(ctx.raw).trim().replace(/[.!~]+$/, '');
  return {
    text: ctx.time ? `‘${title}’, ${ctx.time.label}에 넣을게요. 할일인가요, 일정인가요? 말씀해 주시면 제가 입력해드릴게요.`
      : `‘${title}’, 할일인가요, 일정인가요? 날짜를 말씀하지 않으셔서 오늘로 넣을게요.`,
    choose: [{ label: '일정', q: `${base} 일정 추가해줘` }, { label: '할일', q: `${base} 할일 추가해줘` }],
  };
}

/** 앞에서 '일정인가요, 할일인가요?'라고 물었을 때 '일정'·'할일이야' 같은 짧은 대답 → 고른 쪽 질문 */
export function pickChoice(answer, choose) {
  if (!choose?.length) return null;
  const a = norm(answer).replace(/(이야|이에요|예요|요|로|으로|로해줘|로넣어줘|넣어줘|해줘|입니다)+$/, '');
  if (/^(일정|약속|스케줄|캘린더)$/.test(a)) return choose.find((c) => c.label === '일정')?.q || null;
  if (/^(할일|할거|투두|todo)$/.test(a)) return choose.find((c) => c.label === '할일')?.q || null;
  return null;
}

// ───── 일정 옮기기·지우기 ─────
const MOVE_RE = /(옮겨|옮기|바꿔|바꾸|변경|미뤄|미루|당겨|당기|이동)/;
const DEL_RE = /(지워|지우|삭제|없애|취소해|취소하|빼줘|빼 줘)/;
const RAW_MOVE = /\s*(?:으로|로)\s*(?:좀\s*)?(?:옮겨|옮기|바꿔|바꾸|변경|미뤄|미루|당겨|당기|이동)/;

/** 말한 일정 찾기: 제목이 가장 비슷하고, 날짜를 말했으면 그날, 아니면 가장 가까운 앞으로의 일정 */
function findEvent(ctx, text) {
  const q = norm(text.replace(/일정|약속|스케줄/g, ''));
  const day = parseTime(q, ctx.now);
  const today = ymd(ctx.now);
  let best = [];
  let top = 0;
  for (const e of ctx.agenda.events) {
    const sc = nameScore(q, e.title);
    if (sc < 3) continue;
    if (day?.kind === 'day' && e.startKey !== ymd(day.start)) continue;
    if (sc > top) { top = sc; best = [e]; } else if (sc === top) best.push(e);
  }
  best.sort((a, b) => (a.startKey < today) - (b.startKey < today) || a.startKey.localeCompare(b.startKey) || a.time.localeCompare(b.time));
  // 말한 날에 그 일정이 없으면(요일을 헷갈렸거나 다음 주 걸 말한 경우) 날짜 없이 다시 찾아요
  if (!best.length && day?.kind === 'day') return findEvent(ctx, text.replace(/(다음\s*주|담주|이번\s*주)?\s*[월화수목금토일]요일|\d{1,2}월\s*\d{1,2}일|\d{1,2}일|오늘|내일|모레/g, ' '));
  return best[0] || null;
}
const whenOf = (e) => `${eventLine({ ...e, date: e.startKey }).replace(` ${e.title}`, '')}`;

function changeAnswer(ctx, now) {
  const raw = ctx.raw.trim();
  const isDel = DEL_RE.test(ctx.q) && !MOVE_RE.test(ctx.q);
  // 옮기기: '…을/를 [새 날짜·시간](으)로 옮겨줘'
  let source = raw;
  let target = '';
  if (!isDel) {
    const m = raw.match(RAW_MOVE);
    const before = m ? raw.slice(0, m.index) : raw.replace(/(옮겨|옮기|바꿔|바꾸|변경|미뤄|미루|당겨|당기|이동)[\s\S]*$/, '');
    const obj = before.match(/^(.*\S)(?:을|를)\s+(.*)$/);
    if (obj) { source = obj[1]; target = m ? obj[2] : ''; } else { source = before; target = ''; }
    // '을/를' 없이 '면담 수요일 2시로 옮겨줘': 제목 뒤를 새 날짜로
    if (!obj && m) {
      const e0 = findEvent(ctx, before);
      if (e0) { const i = before.indexOf(e0.title); if (i >= 0) { source = before.slice(0, i + e0.title.length); target = before.slice(i + e0.title.length); } }
    }
  }
  const e = findEvent(ctx, isDel ? raw.replace(DEL_RE, ' ') : source);
  if (!e) return null; // 일정을 못 찾으면 다른 답으로
  if (e.partner || !(ctx.agenda.calendars || []).some((c) => c.id === e.calId)) return { text: `‘${e.title}’${josa(e.title, '은', '는')} ${e.partner ? '반려자' : '보기만 하는'} 캘린더 일정이라 여기서 바꿀 수 없어요.` };
  const base = { kind: '', calId: e.calId, id: e.id, title: e.title };
  if (isDel) {
    return { text: `이 일정을 지울까요?\n· ${whenOf(e)} ${e.title}${e.recurring ? '\n반복 일정이라 이 날 하나만 지워요.' : ''}`, action: { ...base, kind: 'delete' } };
  }
  // '11~12일로', '12월 11일~13일로': 며칠에 걸친 종일 일정으로
  const rg = dayRange(target, now);
  if (rg) {
    const to = { date: rg.from, endDate: rg.to, allDay: true, time: '', endTime: '' };
    return {
      text: `이 일정을 옮길까요?\n· ${whenOf(e)} ${e.title}\n→ ${eventLine({ ...to, title: '' }).trim()}${e.recurring ? '\n반복 일정이라 이 날 하나만 옮겨요.' : ''}`,
      action: { ...base, kind: 'move', to },
    };
  }
  const p = parseQuickEvent(String(target).replace(/에$/, ''), now);
  if (!p.date && p.allDay) return { text: `‘${e.title}’(${whenOf(e)})을 언제로 옮길까요?\n예: ‘${e.title} 수요일 오후 2시로 옮겨줘’` };
  const len = e.allDay ? 0 : (toMin(e.endTime) - toMin(e.time) + 1440) % 1440 || 60;
  const to = { date: p.date || e.startKey, allDay: p.allDay ? e.allDay : false, time: p.allDay ? e.time : p.time, endTime: '' };
  if (!to.allDay) to.endTime = p.time && p.endTime && p.endTime !== hmOf(toMin(p.time) + 60) ? p.endTime : hmOf(toMin(to.time) + len);
  const span = e.allDay && e.endKey > e.startKey ? Math.round((fromKey(e.endKey) - fromKey(e.startKey)) / 86400000) : 0;
  if (span) to.endDate = ymd(new Date(fromKey(to.date).getTime() + span * 86400000));
  return {
    text: `이 일정을 옮길까요?\n· ${whenOf(e)} ${e.title}\n→ ${eventLine({ ...to, title: '' }).trim()}${e.recurring ? '\n반복 일정이라 이 날 하나만 옮겨요.' : ''}`,
    action: { ...base, kind: 'move', to },
  };
}
/** '11~12일', '11일~12일', '12월 11~13일', '12/11~12/12' → { from, to } (날짜만, 지난 날이면 다음 달) */
export function dayRange(text, now = new Date()) {
  const m = String(text || '').match(/(?:(\d{1,2})\s*(?:월|\/)\s*)?(\d{1,2})\s*일?\s*(?:~|-|–|부터)\s*(?:(\d{1,2})\s*(?:월|\/)\s*)?(\d{1,2})\s*일?(?:까지)?/);
  if (!m) return null;
  let y = now.getFullYear();
  let m1 = m[1] ? Number(m[1]) : now.getMonth() + 1;
  const d1 = Number(m[2]), d2 = Number(m[4]);
  const today = ymd(now);
  let from = new Date(y, m1 - 1, d1);
  if (!m[1] && ymd(from) < today) from = new Date(y, m1, d1); // 달을 말 안 했는데 지난 날이면 다음 달
  if (m[1] && ymd(from) < today && m1 < now.getMonth() + 1) from = new Date(y + 1, m1 - 1, d1);
  let to = new Date(from.getFullYear(), m[3] ? Number(m[3]) - 1 : from.getMonth(), d2);
  if (to < from) to = m[3] ? new Date(to.getFullYear() + 1, to.getMonth(), d2) : new Date(to.getFullYear(), to.getMonth() + 1, d2);
  if (from.getDate() !== d1 || to.getDate() !== d2 || to - from > 31 * 86400000) return null;
  return { from: ymd(from), to: ymd(to) };
}
const toMin = (hm) => (hm ? Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) : 0);
const hmOf = (m) => `${String(Math.floor(Math.min(m, 1439) / 60)).padStart(2, '0')}:${String(Math.min(m, 1439) % 60).padStart(2, '0')}`;


// ───── 중도상환 ─────
const KDIGIT = { 영: 0, 공: 0, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const KSMALL = { 십: 10, 백: 100, 천: 1000 };
/** '3천', '오백', '1500', '1.5' → 숫자 (만·억 단위 앞부분) */
function smallNum(seg) {
  if (!seg) return 0;
  if (/^\d+(\.\d+)?$/.test(seg)) return Number(seg);
  let total = 0;
  let cur = null;
  for (const m of seg.matchAll(/\d+(?:\.\d+)?|[영공일이삼사오육칠팔구십백천]/g)) {
    const t = m[0];
    if (/\d/.test(t)) cur = Number(t);
    else if (t in KDIGIT) cur = KDIGIT[t];
    else { total += (cur ?? 1) * KSMALL[t]; cur = null; }
  }
  return total + (cur ?? 0);
}
/**
 * 질문 속 금액(원). '3천만원', '3,000만 원', '1억 5천', '오백만원', '천만원', '1.5억', '30000000원', '500'(만원으로 봐요)
 * 연도·날짜·회차(2027년, 12월, 3회…)는 빼요.
 */
export function parseAmount(raw) {
  const s = String(raw || '').replace(/,/g, '').replace(/\s+/g, '');
  const re = /(?:\d+(?:\.\d+)?|[일이삼사오육칠팔구]?[십백천]|[일이삼사오육칠팔구](?=[십백천만억]))[\d.일이삼사오육칠팔구십백천만억]*(원(?!금))?/g;
  for (const m of s.matchAll(re)) {
    const tok = m[0];
    const nextCh = s[m.index + tok.length] || '';
    // '2027년', '12월', '3회', '5%'처럼 단위 없는 숫자 뒤에 날짜·횟수가 붙으면 금액이 아니에요
    if (/^[년월일회개%시분번주살층평호]/.test(nextCh) && !/[만억원천백]/.test(tok)) continue;
    let t = tok.replace(/원$/, '');
    // '500만만 갚아도', '1억만 갚아도': 끝의 '만'은 '…만(only)'
    if (/[만억]만$/.test(t)) t = t.slice(0, -1);
    if (!/\d|[십백천만억]/.test(t)) continue;
    let v = 0;
    let rest = t;
    const eok = rest.split('억');
    if (eok.length > 1) {
      v += smallNum(eok[0] || '1') * 1e8;
      rest = eok.slice(1).join('');
      // '1억 5천'은 1억 5천만이에요
      if (rest && !rest.includes('만') && smallNum(rest) < 10000) { v += smallNum(rest) * 1e4; rest = ''; }
    }
    const man = rest.split('만');
    if (man.length > 1) { v += smallNum(man[0] || '1') * 1e4; rest = man.slice(1).join(''); }
    v += smallNum(rest);
    if (!v) continue;
    // 단위 없이 '500', '3000'만 말하면 만원으로 (대출 이야기에서 500원·3000원을 갚을 일은 없어요)
    if (!/[만억원]/.test(tok) && v < 100000) v *= 1e4;
    if (v < 10000) continue;
    return Math.round(v);
  }
  return null;
}

const PREPAY_RE = /갚아도|상환해도|갚아버려도|중도상환|중도에갚|조기상환|미리갚|먼저갚|미리상환|먼저상환|일부상환|부분상환|추가상환|추가로갚|더갚|선상환|원금상환|원금을?갚|원금만갚|목돈|털어|털면|갚으면|갚는다면|갚을경우|갚는경우|갚아버리면|갚았을때|갚을때|상환하면|상환한다면|상환시|상환할경우|상환했을때|넣으면|넣는다면|중도상환수수료|상환수수료/;
const PAYOFF_ALL_RE = /(전액|전부|다|한번에|한꺼번에|싹|완전히|몽땅)(상환|갚)/;
function asksPrepay(q) {
  const loanTalk = /대출|원금|상환|중도|빚|주담대|공제회|보금자리|대출금|월상환|월납입|납입금/.test(q);
  if (!loanTalk && !/갚/.test(q)) return false;
  if (/중도상환|조기상환|상환수수료|일부상환|부분상환|추가상환|선상환/.test(q)) return true;
  if (PAYOFF_ALL_RE.test(q) && /얼마|필요|드는|들어|수수료|하려면|으려면|있어야/.test(q)) return true;
  return PREPAY_RE.test(q) && parseAmount(q) != null;
}

const monthsText = (n) => (n >= 12 ? `${Math.floor(n / 12)}년${n % 12 ? ` ${n % 12}개월` : ''}` : `${n}개월`);
const yearRate = (sim, loan) => (loan.schedule?.length && sim.balance ? (sim.next ? (loanFirstInterest(loan, sim) / sim.balance) * 1200 : 0) : Number(loan.rate) || 0);
function loanFirstInterest(loan, sim) {
  const r = loan.schedule.find((x) => x.date === sim.next?.date);
  return r ? r.interest : 0;
}
function feeLine(f) {
  if (!f.known) return '· 중도상환수수료: 수수료율을 넣지 않아서 빼고 계산했어요. 부채 탭에서 대출을 눌러 넣을 수 있어요.';
  if (!f.rate) return '· 중도상환수수료: 없어요.';
  if (f.ended) return '· 중도상환수수료: 수수료 기간이 끝나서 없어요.';
  return `· 중도상환수수료: 약 ${wonExact(f.fee)} (${pct(f.rate, 2)}${f.feeEnd && f.ratio < 1 ? `, ${Number(f.feeEnd.slice(0, 4))}년 ${Number(f.feeEnd.slice(5))}월까지 남은 기간만큼 줄어든 금액` : ''})`;
}

function prepayAnswer(ctx, raw) {
  const { list, picked } = loansOf(ctx);
  const q = ctx.q;
  const wantsAll = PAYOFF_ALL_RE.test(q);
  const amount = parseAmount(raw);
  if (!wantsAll && amount == null) {
    // 금액 없이 물으면: 대출별 남은 원금과 수수료, 그리고 물어보는 법
    return {
      text: `얼마를 먼저 갚을지 말씀해 주시면 월상환액과 아끼는 이자를 계산해 드릴게요.\n${list.map((l) => {
        const f = prepayFee(l, 10_000_000, ctx.now);
        const fee = !f.known ? '수수료율 미입력' : !f.rate ? '수수료 없음' : f.ended ? '수수료 기간 끝남' : `수수료 ${pct(f.rate, 2)}${f.feeEnd ? ` (${Number(f.feeEnd.slice(0, 4))}년 ${Number(f.feeEnd.slice(5))}월까지)` : ''}, 1천만원 갚으면 약 ${wonExact(f.fee)}`;
        return `· ${l.name}: 남은 원금 ${wonExact(simulatePrepay(l, 0, ctx.now).balance)} · ${fee}`;
      }).join('\n')}\n예: ‘${list[0]?.name || '대출'} 3천만원 먼저 갚으면?’`,
      chips: list.slice(0, 2).map((l) => ask1(`${l.name} 1000만원 먼저 갚으면?`)),
    };
  }
  const focusTerm = /기간|만기|일찍|빨리|단축|몇년|몇개월|언제끝/.test(q);
  const blocks = [];
  const sims = [];
  for (const l of list) {
    const sim = simulatePrepay(l, wantsAll ? Infinity : amount, ctx.now);
    sims.push({ l, sim });
    if (sim.empty) { blocks.push(`${l.name}: 남은 원금이 없어요.`); continue; }
    const f = sim.fee;
    if (sim.all) {
      const need = sim.balance + (f.fee || 0);
      blocks.push(`${l.name}${wantsAll ? `${josa(l.name, '을', '를')} 한 번에 다 갚으려면` : `${josa(l.name, '은', '는')} 남은 원금이 ${wonExact(sim.balance)}이라 다 갚게 돼요. 그러려면`} ${wonExact(need)}이 필요해요.${f.fee ? ` (원금 ${wonExact(sim.balance)} + 수수료 ${wonExact(f.fee)})` : ''}${sim.interestBefore ? `\n· 앞으로 낼 이자 약 ${won(sim.interestBefore)}을 아껴요.` : ''}\n${feeLine(f)}`);
      continue;
    }
    const lines = [`${l.name}에 ${wonExact(sim.amount)}을 먼저 갚으면${sim.next.date ? ` (${mdw(toDate(sim.next.date))} 회차부터)` : ''}`];
    const monthly = `· 월상환액: ${wonExact(sim.next.before)} → 약 ${wonExact(sim.next.after)} (${wonExact(sim.next.before - sim.next.after)} 줄어요)${l.method === 'graduated' || l.schedule?.length ? ' · 다음 회차 기준' : ''}`;
    if (!sim.term) {
      // 만기가 없으면 원금 상환 계획을 알 수 없어서 이자만으로 계산해요 (만기일시는 원래 이자만 내요)
      lines.push(`· 월상환액: ${wonExact(sim.next.before)} → 약 ${wonExact(sim.next.after)} (${wonExact(sim.next.before - sim.next.after)} 줄어요)`, `· 남은 원금: ${wonExact(sim.balance)} → ${wonExact(sim.after)}`);
      if (l.method !== 'bullet') lines.push('· 만기가 입력되지 않아서 이자만으로 계산했어요. 부채 탭에서 이 대출의 만기를 넣으면 원금까지 포함한 월상환액과 아끼는 이자를 계산해 드려요.');
    } else {
      const shorter = sim.shorter ? `· 기간을 줄이면: 월상환액은 그대로, ${monthsText(sim.shorter.months)} 일찍 끝나고 이자 약 ${won(sim.shorter.saved)}을 아껴요.` : '';
      const lower = `· 월상환액을 줄이면: 만기까지 이자 약 ${won(sim.lower.saved)}을 아껴요.`;
      if (focusTerm && shorter) lines.push(shorter, monthly, lower);
      else lines.push(monthly, lower, shorter);
      lines.push(`· 남은 원금: ${wonExact(sim.balance)} → ${wonExact(sim.after)}`);
    }
    lines.push(feeLine(f));
    blocks.push(lines.filter(Boolean).join('\n'));
  }
  let tail = '\n\n금리가 그대로라고 보고 계산한 예상이에요. 실제 금액은 은행에서 확인해 주세요.';
  if (wantsAll && sims.length > 1) {
    const need = sims.reduce((a, x) => a + (x.sim.empty ? 0 : x.sim.balance + (x.sim.fee.fee || 0)), 0);
    blocks.unshift(`대출을 모두 갚으려면 ${wonExact(need)}이 필요해요.`);
  }
  if (!picked && sims.length > 1 && !wantsAll) {
    const rated = sims.filter((x) => !x.sim.empty).map((x) => ({ ...x, rate: yearRate(x.sim, x.l) })).sort((a, b) => b.rate - a.rate);
    if (rated.length > 1 && rated[0].rate) tail = `\n\n어느 대출에 갚을지 고르신다면: 보통 금리가 높은 쪽부터 갚는 게 이득이에요. ${rated.map((x) => `${x.l.name} 연 약 ${pct(x.rate, 2)}`).join(', ')}.${rated[0].sim.fee.fee ? ` 다만 ${rated[0].l.name}${josa(rated[0].l.name, '은', '는')} 수수료 약 ${wonExact(rated[0].sim.fee.fee)}도 함께 따져 보세요.` : ''}${tail}`;
  }
  return { text: `${blocks.join('\n\n')}${tail}` };
}

// ───── 메모 ─────
const MEMO_SAVE = /(메모해|메모로남겨|메모남겨|메모해둬|적어둬|기억해둬|기억해줘)/;

function memoSave(raw) {
  const text = String(raw).trim()
    .replace(/^메모\s*[:：]\s*/, '')
    .replace(/\s*(?:이?라고|을|를)?\s*(?:좀\s*)?(?:메모|적어|기억)[\s\S]*$/, '')
    .trim();
  if (!text) return { text: '무엇을 메모할까요? 예: ‘와이파이 비밀번호 바뀜 메모해줘’' };
  return { text: `메모해 둘게요.\n· ${text}`, action: { kind: 'memo', text } };
}

function memoFind(q, memos) {
  const list = [...(memos || [])].sort((a, b) => (!!b.pinned - !!a.pinned) || (b.createdAt || 0) - (a.createdAt || 0));
  if (!list.length) return { text: '아직 메모가 없어요. ‘…메모해줘’라고 하면 메모에 저장해 둘게요.' };
  const word = q.replace(/메모|보여줘|보여|알려줘|알려|찾아줘|찾아|뭐있어|뭐야|뭐|있어|에서|좀|내|최근|목록|전부|다/g, '');
  const hits = word.length >= 2 ? list.filter((m) => norm(m.text).includes(word)) : list;
  const line = (m) => `· ${String(m.text).split('\n')[0]}${m.pinned ? ' (고정)' : ''}`;
  if (word.length >= 2 && !hits.length) return { text: `‘${word}’ 들어간 메모는 없어요.` };
  return { text: `${word.length >= 2 ? `‘${word}’ 들어간 메모예요.` : `메모 ${list.length}개 중 최근 것이에요.`}\n${hits.slice(0, 5).map(line).join('\n')}${hits.length > 5 ? `\n· 그 밖에 ${hits.length - 5}개` : ''}` };
}
