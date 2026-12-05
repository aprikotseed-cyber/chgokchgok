// 비서와 기록: 비서는 기록(일기 · 독서 · 운동 · 몸무게)을 보지 않아요.
// 기록은 넘겨받지도 않고, 기록을 묻는 말에는 '기록 탭에서 확인해 주세요'라고만 답해요.
// (비서는 일정·할일·메모·자산을 돕는 용도. 기록은 기록 탭에서 PIN·Face ID로 열어 봐요)

// ───── 무엇을 묻는지 ─────
const BOOK_RE = /책|(?<!구)독서|완독|읽은|읽었|읽는|읽고있|읽고싶|읽을|인상깊은문장|좋은문장|밑줄|한줄감상|별점/;
const WEIGHT_RE = /몸무게|체중|bmi|비만|감량|살빠|살쪘|살이빠|살이쪘|몇키로|몇kg/;
// 운동 '기록'을 묻는 말 (일정을 묻는 '운동 몇 시야', '내일 운동 있어'는 일정 쪽)
const WORKOUT_RE = /운동(을|은|한|했|기록|일지|량|횟수|시간|얼마|몇번|몇회|몇일|며칠)|몇번운동|몇번했|칼로리|kcal|소모|운동한|운동했|뛰었|달렸|뛴거|달린거|걸은거|러닝(을|은|한|했|몇|얼마)|달리기(를|한|했|몇)|자전거(를|탄|탔|몇)|걷기(를|한|했|몇)|헬스(한|했|몇번)|등산(한|했|몇번)|수영(한|했|몇번)|마지막운동|최근운동|운동거리|몇km|몇키로뛰|얼마나뛰|얼마나달(렸|린)/;
const DIARY_RE = /일기|고민거리/;

export const JOURNAL_OFF = '운동·독서·일기 같은 기록은 비서가 보지 않아요. 기록 탭에서 확인해 주세요.';

/** 기록을 묻는 말이면 { via: 'journalOff', text } / 아니면 null */
export function journalAnswer(ctx) {
  const q = ctx.q;
  // 일정·할일 이름을 통째로 말하면 그쪽 ('읽고 싶은 책 정리 언제까지야' → 할일)
  const nk = (s) => String(s || '').toLowerCase().replace(/[\s·.,!?~'"()\-_/]+/g, '');
  const named = (ctx.ents || []).some((e) => ['event', 'task'].includes(e.type) && q.includes(nk(e.name)));
  const asksRecord = ((DIARY_RE.test(q) || BOOK_RE.test(q) || /감상(보여|알려|뭐|어때)/.test(q)) && !named) || WEIGHT_RE.test(q)
    || (WORKOUT_RE.test(q) && !/일정|약속|스케줄|넣어|추가|잡아/.test(q));
  return asksRecord ? { via: 'journalOff', text: JOURNAL_OFF } : null;
}
