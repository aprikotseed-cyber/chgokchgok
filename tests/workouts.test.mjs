import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normType, parseMinutes, parseKm, parseKcal, parseWhen, fromShortcut, normWorkout, workoutsBetween, workoutTotals, weekCount,
  workoutLine, minutesLabel, kmLabel, paceLabel, weightList, bmi, bmiLabel, weightSeries, weightGoal, matchWorkouts, coachingDue, cheerText, afterText, briefingLine,
  tidyWorkouts, sessionsFromDay, workoutsFromMarks, fillFromDay, pickRaws,
} from '../js/workouts.js';
import { goalProgress, weeklyReview } from '../js/goals.js';

test('운동 종류: 애플 운동 앱 이름(한국어·영어)을 차곡차곡 이름으로', () => {
  assert.equal(normType('실외 달리기'), '달리기');
  assert.equal(normType('Running'), '달리기');
  assert.equal(normType('러닝'), '달리기'); // 예전에 저장한 이름도
  assert.equal(normType('실내 걷기'), '걷기');
  assert.equal(normType('전통적인 근력 강화 운동'), '헬스');
  assert.equal(normType('Functional Strength Training'), '헬스');
  assert.equal(normType('고강도 인터벌 트레이닝'), '인터벌');
  assert.equal(normType('Hiking'), '등산');
  assert.equal(normType('실외 사이클'), '자전거');
  assert.equal(normType('사이클'), '자전거');
  assert.equal(normType('수영장 수영'), '수영');
  assert.equal(normType('배드민턴'), '구기');
  assert.equal(normType(''), '기타');
  assert.equal(normType('크로스핏'), '크로스핏'); // 모르는 이름은 그대로
});

test('시간·거리·칼로리: 단축어가 보내는 여러 모양', () => {
  assert.equal(parseMinutes('0:32:10'), 32);
  assert.equal(parseMinutes('32:10'), 32);
  assert.equal(parseMinutes('1시간 5분'), 65);
  assert.equal(parseMinutes('1 hr 5 min'), 65);
  assert.equal(parseMinutes('1920초'), 32);
  assert.equal(parseMinutes(1920), 32); // 큰 숫자는 초
  assert.equal(parseMinutes(45), 45);
  assert.equal(parseMinutes(''), 0);
  assert.equal(parseKm('5.12 km'), 5.12);
  assert.equal(parseKm('5,120 m'), 5.12);
  assert.equal(parseKm('3.1 mi'), 4.99);
  assert.equal(parseKm(''), 0);
  assert.equal(parseKcal('312 kcal'), 312);
  assert.equal(parseKcal('1,306 kJ'), 312);
  assert.equal(parseKcal('1,234.6 Cal'), 1235);
});

test('날짜·시각: 단축어 날짜 형식', () => {
  assert.deepEqual(parseWhen('2026-11-24 19:30'), { date: '2026-11-24', start: '19:30' });
  assert.deepEqual(parseWhen('2026. 11. 24. 오후 7:30'), { date: '2026-11-24', start: '19:30' });
  assert.deepEqual(parseWhen('2026년 11월 24일 오전 12:05'), { date: '2026-11-24', start: '00:05' });
  assert.deepEqual(parseWhen('', new Date(2026, 10, 3)), { date: '2026-11-03', start: '' });
});

test('단축어 문서 → 운동 기록', () => {
  const w = fromShortcut({ type: '실외 달리기', start: '2026-11-24 06:40', duration: '0:32:10', distance: '5.12 km', kcal: '312 kcal' });
  assert.deepEqual(w, { date: '2026-11-24', start: '06:40', type: '달리기', minutes: 32, km: 5.12, kcal: 312, source: 'watch', memo: '' });
  // 저장된 단축어 문서(via)도 같은 모양으로
  const n = normWorkout({ id: 'x', via: 'shortcut', type: 'Yoga', start: '2026-11-24 21:00', minutes: '40', kcal: '120' });
  assert.equal(n.type, '요가');
  assert.equal(n.minutes, 40);
  assert.equal(n.source, 'watch');
  // 직접 입력한 기록은 그대로
  const m = normWorkout({ id: 'y', date: '2026-11-23', type: '헬스', minutes: 50, kcal: 300, source: 'manual' });
  assert.equal(m.minutes, 50);
  assert.equal(m.source, 'manual');
});

const LOG = [
  { id: '1', date: '2026-11-17', start: '06:30', type: '러닝', minutes: 30, km: 5, kcal: 300, source: 'watch' },
  { id: '2', date: '2026-11-19', start: '19:40', type: '헬스', minutes: 60, km: 0, kcal: 350, source: 'watch' },
  { id: '3', date: '2026-11-19', start: '21:00', type: '걷기', minutes: 20, km: 1.5, kcal: 80, source: 'manual' },
  { id: '4', date: '2026-11-03', start: '', type: '러닝', minutes: 40, km: 7, kcal: 420, source: 'manual' },
];

test('합계·주간 횟수(하루 여러 번은 1회)', () => {
  const w = workoutsBetween(LOG, '2026-11-16', '2026-11-22');
  assert.equal(w.length, 3);
  assert.equal(w[0].id, '3'); // 최신순
  assert.deepEqual(workoutTotals(w), { count: 3, days: 2, minutes: 110, km: 6.5, kcal: 730 });
  assert.equal(weekCount(LOG, '2026-11-16', '2026-11-22'), 2);
  assert.equal(workoutLine({ ...LOG[0], type: normType(LOG[0].type) }), '달리기 · 30분 · 5km · 300kcal');
  assert.equal(workoutLine({ type: '헬스', minutes: 65, km: 0, kcal: 0 }), '헬스 · 1시간 5분');
  assert.equal(minutesLabel(120), '2시간');
  assert.deepEqual([5.04, 0.35, 12.3, 5, 0.004].map(kmLabel), ['5.04km', '0.35km', '12.3km', '5km', '0km']);
  assert.equal(minutesLabel(32.5), '32분 30초');
  assert.equal(minutesLabel(61 + 5 / 60), '1시간 1분 5초');
});

test('몸무게·BMI·목표 체중', () => {
  const list = weightList({ '2026-11-01': { kg: 80 }, '2026-11-20': { kg: 77.5, source: 'health' }, '2026-10-01': { kg: 81 }, bad: { kg: 0 } });
  assert.deepEqual(list.map((x) => x.date), ['2026-10-01', '2026-11-01', '2026-11-20']);
  assert.equal(list[2].source, 'health');
  assert.equal(bmi(175, 77.5), 25.3);
  assert.equal(bmiLabel(25.3), '1단계 비만');
  assert.equal(bmiLabel(22.9), '정상');
  assert.equal(bmiLabel(23), '비만 전단계');
  assert.equal(bmi(0, 70), 0);
  assert.equal(weightSeries(list, new Date(2026, 10, 24), 30).length, 2);
  const g = weightGoal(list, 75, '2026-11-01');
  assert.equal(g.start, 80);
  assert.equal(g.left, 2.5);
  assert.equal(Math.round(g.pct), 50);
  assert.equal(weightGoal(list, 0), null);
});

const kstMs = (d, hm) => new Date(`${d}T${hm}:00`).getTime(); // 테스트는 로컬 시각 기준
const AG = { events: [
  { id: 'e1', calName: 'Exercise', title: '헬스', startKey: '2026-11-19', endKey: '2026-11-19', time: '19:30', endTime: '20:30', allDay: false },
  { id: 'e2', calName: 'Exercise', title: '러닝', startKey: '2026-11-20', endKey: '2026-11-20', time: '', endTime: '', allDay: true },
  { id: 'e3', calName: 'Work', title: '회의', startKey: '2026-11-19', endKey: '2026-11-19', time: '19:00', endTime: '20:00', allDay: false },
  { id: 'e4', calName: 'exercise', title: '필라테스', startKey: '2026-11-19', endKey: '2026-11-19', time: '07:00', endTime: '08:00', allDay: false, partner: true },
] };

test('일정에 맞는 운동 기록 찾기', () => {
  assert.deepEqual(matchWorkouts(AG.events[0], LOG).map((w) => w.id), ['2', '3']);
  assert.deepEqual(matchWorkouts({ ...AG.events[0], time: '06:00', endTime: '07:00' }, LOG).map((w) => w.id), []);
  assert.deepEqual(matchWorkouts(AG.events[1], LOG), []); // 20일엔 기록 없음
});

test('코칭: 30분 전 응원, 끝나고 1시간 뒤 칭찬·재촉, 한 번만', () => {
  const at = (d, hm) => kstMs(d, hm);
  let due = coachingDue(AG, LOG, at('2026-11-19', '19:05'), {}, kstMs);
  assert.deepEqual(due.map((x) => x.kind), ['cheer']);
  assert.equal(due[0].ev.id, 'e1'); // 업무·반려자 일정은 빼요
  assert.deepEqual(coachingDue(AG, LOG, at('2026-11-19', '19:05'), { [due[0].key]: 1 }, kstMs), []);
  due = coachingDue(AG, LOG, at('2026-11-19', '21:35'), {}, kstMs);
  assert.deepEqual(due.map((x) => x.kind), ['after']);
  assert.equal(due[0].done.length, 2);
  assert.match(afterText(due[0].ev, due[0].done).title, /완료/);
  assert.deepEqual(coachingDue(AG, LOG, at('2026-11-19', '20:50'), {}, kstMs), []); // 아직 1시간 안 됨
  assert.deepEqual(coachingDue(AG, LOG, at('2026-11-20', '20:00'), {}, kstMs), []); // 종일 일정은 저녁 9시부터
  due = coachingDue(AG, LOG, at('2026-11-20', '21:10'), {}, kstMs);
  assert.equal(due.length, 1);
  assert.match(afterText(due[0].ev, due[0].done).title, /어땠어요/);
  const c = cheerText(AG.events[0], { weekDone: 1, goal: 3 });
  assert.match(c.body, /19:30 ‘헬스’/);
  assert.match(c.body, /이번 주 1\/3회/);
  assert.match(cheerText(AG.events[0], { weekDone: 3, goal: 3 }).body, /목표 3회 달성이에요/);
  assert.match(cheerText(AG.events[0], { weekDone: 4, goal: 3 }).body, /이미 달성/);
  assert.match(afterText(AG.events[0], LOG.slice(1, 2), { weekDone: 3, goal: 3 }).body, /이미 달성/);
});

test('아침 브리핑 운동 줄', () => {
  assert.equal(briefingLine(AG, LOG, new Date(2026, 10, 19), 3, '2026-11-16'), '└ 운동 : 19:30 헬스 · 이번 주 2/3회');
  assert.equal(briefingLine(AG, LOG, new Date(2026, 10, 21), 3, '2026-11-16'), '└ 운동 : 이번 주 2/3회');
  assert.equal(briefingLine(AG, LOG, new Date(2026, 10, 21), 0, '2026-11-16'), null);
  assert.equal(briefingLine(AG, LOG, new Date(2026, 10, 20), 0), '└ 운동 : 러닝');
});

test('목표: 운동 일지로 세기 (주 N회·거리·칼로리·체중)', () => {
  const today = new Date(2026, 10, 22);
  const data = { body: { height: 175, goalWeight: 75 } };
  const weights = { '2026-01-05': { kg: 82 }, '2026-11-20': { kg: 78 } };
  const ctx = { data, today, workouts: LOG, weights, agenda: AG };
  assert.equal(goalProgress({ kind: 'exercise', targetCount: 3 }, ctx).current, 2);
  // 운동 일지가 비어 있으면 Exercise 캘린더 일정으로
  assert.equal(goalProgress({ kind: 'exercise', targetCount: 3 }, { ...ctx, workouts: [] }).current, 2);
  const d = goalProgress({ kind: 'distance', targetKm: 500 }, ctx);
  assert.equal(d.current, 13.5);
  assert.match(d.text, /13.5km \/ 500km/);
  const k = goalProgress({ kind: 'kcal', targetKcal: 5000 }, ctx);
  assert.equal(k.current, 1150);
  const w = goalProgress({ kind: 'weight' }, ctx); // 목표 체중은 몸 정보에서
  assert.equal(w.current, 78);
  assert.equal(w.sub, '목표까지 3kg');
  assert.equal(Math.round(w.pct), 57);
  assert.equal(goalProgress({ kind: 'weight', targetKg: 70 }, { ...ctx, weights: {} }).text, '아직 몸무게 기록이 없어요');
});

test('주간 돌아보기: 운동 일지 + 계획', () => {
  const r = weeklyReview({ data: { goals: [{ kind: 'exercise', targetCount: 2, title: '운동' }] }, agenda: AG, tasks: [], today: new Date(2026, 10, 22), workouts: LOG });
  assert.match(r.body, /└ 운동 2회 \(계획 2회 · 1시간 50분 · 730kcal\) · 목표 주 2회 달성/);
});

test('단축어 기록 정리: 빈 기록과 같은 운동 두 번은 빼요', () => {
  const list = [
    { id: 'e', date: '2026-11-29', start: '', type: '운동', minutes: 0, km: 0, kcal: 0, source: 'watch', createdAt: 1 },
    { id: 'a', date: '2026-11-29', start: '06:40', type: '운동', minutes: 30, km: 3, kcal: 250, source: 'watch', createdAt: 2 },
    { id: 'b', date: '2026-11-29', start: '06:40', type: '운동', minutes: 65, km: 3, kcal: 520, source: 'watch', createdAt: 3 },
    { id: 'm', date: '2026-11-29', start: '', type: '헬스', minutes: 0, km: 0, kcal: 0, source: 'manual', createdAt: 4 },
  ];
  const r = tidyWorkouts(list);
  assert.deepEqual(r.keep.map((w) => w.id).sort(), ['b', 'm']);
  assert.deepEqual(r.drop.sort(), ['a', 'e']);
});

test('하루치 원자료 → 운동별로 나누기 (10분 넘게 끊기면 다른 운동, 10분 미만은 빼요)', () => {
  const t = (h, m) => `2026년 11월 29일 ${h < 12 ? '오전' : '오후'} ${h > 12 ? h - 12 : h}:${String(m).padStart(2, '0')}`;
  const ex = [];
  for (let m = 0; m < 40; m++) ex.push(t(9, 17 + m > 59 ? 17 + m - 60 : 17 + m).replace(/9:(\d\d)/, (_, mm) => (17 + m > 59 ? `10:${mm}` : `9:${mm}`)));
  for (let m = 0; m < 25; m++) ex.push(t(10, 20 + m)); // 10:20~10:44 (14분 쉬고 두 번째 운동)
  for (let m = 0; m < 5; m++) ex.push(t(13, m)); // 13:00~13:04 (잠깐 빨리 걸음 → 빼요)
  const raw = {
    via: 'shortcut-day', ex: ex.join('\n'),
    kt: [t(9, 20), t(9, 50), t(10, 30), t(12, 0)].join('\n'), kv: ['100', '150.5', '200', '30'].join('\n'),
    dt: [t(9, 30)].join('\n'), dv: '3.2',
  };
  const s = sessionsFromDay(raw, new Date(2026, 10, 29, 15));
  assert.equal(s.length, 2);
  assert.deepEqual(s.map((x) => [x.start, x.minutes, x.kcal, x.km]), [['09:17', 40, 251, 3.2], ['10:20', 25, 200, 0]]);
  assert.equal(s[0].id, 'wd-20261129-0917');
  assert.equal(normWorkout({ id: 'r', via: 'shortcut-day' }), null);
});

test('운동 시작·끝 표시 → 운동별 기록 (종류는 종류별 단축어에서, 없으면 기타)', () => {
  const now = new Date(2026, 10, 29, 20);
  const marks = [
    { id: 's1a', via: 'mark', kind: 'start', at: '2026-11-29 10:02', type: '' },        // '모두'
    { id: 's1b', via: 'mark', kind: 'start', at: '2026-11-29 10:02', type: '러닝' },    // 실외 달리기
    { id: 'e1', via: 'mark', kind: 'end', at: '2026-11-29 10:40' },
    { id: 's2', via: 'mark', kind: 'start', at: '2026-11-29 10:45', type: '' },          // 4가지 말고 다른 운동
    { id: 'e2', via: 'mark', kind: 'end', at: '2026-11-29 11:05' },
    { id: 's3', via: 'mark', kind: 'start', at: '2026-11-29 19:30', type: '하이킹' },    // 아직 안 끝남
  ];
  const r = workoutsFromMarks(marks, now);
  assert.deepEqual(r.workouts.map((w) => [w.id, w.start, w.type, w.minutes]), [['wm-20261129-1002', '10:02', '달리기', 38], ['wm-20261129-1045', '10:45', '기타', 20]]);
  assert.deepEqual(r.used.sort(), ['e1', 'e2', 's1a', 's1b', 's2']); // 끝나지 않은 s3는 기다려요
  assert.equal(normWorkout({ id: 'x', via: 'mark' }), null);

  // 하루치 칼로리·거리로 채우기: 운동 시간 안의 것만
  const t = (hm) => `2026년 11월 29일 오전 ${hm}`;
  const raw = { via: 'shortcut-day', kt: [t('9:17'), t('10:05'), t('10:30'), t('10:50'), t('11:20')].join('\n'), kv: ['40', '120', '150.4', '90', '30'].join('\n'), dt: [t('10:10'), t('10:35')].join('\n'), dv: ['2.5', '3.1'].join('\n') };
  const filled = fillFromDay(r.workouts, raw, now);
  assert.deepEqual(filled.map((w) => [w.type, w.kcal, w.km]), [['달리기', 270, 5.6], ['기타', 90, 0]]);
  // 직접 넣은 운동: 비어 있는 칸만 채워요 (칼로리를 넣어 두었으면 거리만)
  const manual = [{ id: 'm1', date: '2026-11-29', start: '10:00', minutes: 40, type: '등산', km: 0, kcal: 0, source: 'manual' }, { id: 'm2', date: '2026-11-29', start: '10:00', minutes: 40, type: '등산', km: 0, kcal: 500, source: 'manual' }];
  assert.deepEqual(fillFromDay(manual, raw, now).map((w) => [w.id, w.kcal, w.km]), [['m1', 270, 5.6], ['m2', 500, 5.6]]);
  assert.equal(fillFromDay([{ ...manual[0], kcal: 300, km: 4 }], raw, now).length, 0); // 둘 다 있으면 그대로
  // 거리의 시각·값 개수가 다르면(짝이 어긋남) 거리는 건드리지 않고 칼로리만 채워요
  const bad = fillFromDay(r.workouts, { ...raw, dt: raw.kt }, now);
  assert.deepEqual(bad.mismatch, ['거리']);
  // 아주 작은 값은 단축어가 '8.5e-05'처럼 지수로 보내요 → 8.5km가 아니라 0.000085km
  const tiny = fillFromDay([manual[0]], { kt: t('10:01'), kv: '100', dt: [t('10:01'), t('10:02'), t('10:03')].join('\n'), dv: ['0.5', '8.5e-05', '1.2E-3'].join('\n') }, now);
  assert.deepEqual(tiny.map((w) => [w.kcal, w.km]), [[100, 0.5]]);
  assert.deepEqual(bad.map((w) => [w.type, w.kcal, w.km]), [['달리기', 270, 0], ['기타', 90, 0]]);
});

test('운동 원자료: 같은 날 보낸 것은 합치고, 다른 것에 모두 담긴 것과 어제보다 오래된 것은 지워요', () => {
  const now = new Date(2026, 11, 1, 20, 0);
  const t = (d, hm) => `2026년 ${d} 오후 ${hm}`;
  const raws = [
    { id: 'old', kt: t('11월 29일', '1:00'), kv: '10' },                                  // 그제 → 지워요
    { id: 'y', kt: t('11월 30일', '1:00'), kv: '10' },                                    // 어제 → 남겨요
    { id: 'a', kt: [t('12월 1일', '1:00'), t('12월 1일', '1:01')].join('\n'), kv: '1\n2' },
    { id: 'b', kt: t('12월 1일', '1:00'), kv: '1' },                                      // a에 모두 담김 → 지워요
    { id: 'c', kt: [t('12월 1일', '1:01'), t('12월 1일', '7:30')].join('\n'), kv: '2\n5', dt: t('12월 1일', '7:30'), dv: '0.4' }, // 최근 몇 시간치 → 합쳐요
  ];
  const r = pickRaws(raws, now);
  assert.equal(r.keep.length, 2);
  assert.deepEqual(r.drop.sort(), ['b', 'old']);
  const day = r.keep.find((x) => x.id !== 'y');
  assert.deepEqual(day.kv.split('\n').sort(), ['1', '2', '5']);
  assert.equal(day.kt.split('\n').length, 3);
  assert.equal(day.dv, '0.4');
});

test('운동 원자료: 같은 분에 같은 값이 여러 번 있어도 모두 더해요 (합칠 때 지우지 않아요)', () => {
  const now = new Date(2026, 11, 21, 20, 0);
  const t = (hm) => `2026년 12월 21일 오전 ${hm}`;
  const same = [t('7:52'), t('7:52'), t('7:52'), t('7:53')].join('\n');
  const one = { id: 'a', kt: same, kv: '1.5\n1.5\n1.5\n2' };
  const again = { id: 'b', kt: [t('7:52'), t('7:52'), t('7:53'), t('7:54')].join('\n'), kv: '1.5\n1.5\n2\n3' }; // 나중에 보낸 것(겹침 + 새 줄)
  const r = pickRaws([one, again], now);
  assert.equal(r.keep.length, 1);
  assert.deepEqual(r.drop, []);
  const vals = r.keep[0].kv.split('\n').map(Number);
  assert.equal(vals.length, 5);
  assert.equal(vals.reduce((a, x) => a + x, 0), 1.5 * 3 + 2 + 3);
  const walk = { id: 'w', date: '2026-12-21', start: '07:51', minutes: 40, type: '걷기', source: 'watch', kcal: 0, km: 0 };
  assert.deepEqual(fillFromDay([walk], r.keep[0], now).map((w) => w.kcal), [10]);
});

test('직접 고친 워치 운동은 단축어 값으로 덮어쓰지 않아요', () => {
  const now = new Date(2026, 11, 21, 20, 0);
  const t = (hm) => `2026년 12월 20일 오후 ${hm}`;
  const raw = { kt: [t('3:58'), t('4:00')].join('\n'), kv: '1\n2', dt: t('3:58'), dv: '0.1' };
  const w = { id: 'w', date: '2026-12-20', start: '15:57', minutes: 33, type: '걷기', source: 'watch', kcal: 150, km: 0 };
  assert.deepEqual(fillFromDay([w], raw, now).map((x) => [x.kcal, x.km]), [[3, 0.1]]);            // 그냥 워치 운동은 다시 계산
  assert.deepEqual(fillFromDay([{ ...w, edited: true }], raw, now).map((x) => [x.kcal, x.km]), [[150, 0.1]]); // 고친 건 빈 칸(거리)만
  assert.equal(normWorkout({ ...w, edited: true }, now).edited, true);
});

test('몸무게는 소수 둘째 자리까지 그대로', () => {
  assert.deepEqual(weightList({ '2026-12-01': { kg: 72.36 }, '2026-12-02': { kg: '72.345' } }).map((x) => x.kg), [72.36, 72.35]);
  assert.equal(weightGoal(weightList({ '2026-12-02': { kg: 72.36 } }), 70, '2026-01-01').left, 2.36);
});

test('걷기 끝 · 달리기 시작이 같은 분이어도 달리기는 다음 끝 표시와 짝 지어요', () => {
  const now = new Date(2026, 11, 2, 23, 0);
  const at = (hm) => `2026-12-02 ${hm}`;
  // 앞 걷기는 이미 기록되어 시작 표시가 지워졌고, 끝 표시(20:23)만 아직 남아 있는 경우
  const marks = [
    { id: 'e1', via: 'mark', kind: 'end', at: at('20:23') },
    { id: 's2', via: 'mark', kind: 'start', at: at('20:23'), type: '러닝' },
    { id: 'e2', via: 'mark', kind: 'end', at: at('20:54') },
    { id: 's3', via: 'mark', kind: 'start', at: at('20:54'), type: '걷기' },
    { id: 'e3', via: 'mark', kind: 'end', at: at('21:48') },
  ];
  const r = workoutsFromMarks(marks, now);
  assert.deepEqual(r.workouts.map((w) => [w.start, w.type, w.minutes]), [['20:23', '달리기', 31], ['20:54', '걷기', 54]]);
  assert.ok(!r.used.includes('e1')); // 짝 없는 끝 표시는 하루 동안 남겨요
  assert.ok(workoutsFromMarks(marks, new Date(2026, 11, 4)).used.includes('e1'));
});

test('달리기 평균 페이스', () => {
  assert.equal(paceLabel(42.5, 7.87), `5'24"/km`);
  assert.equal(paceLabel(30, 5), `6'00"/km`);
  assert.equal(paceLabel(30, 0), '');
  assert.equal(paceLabel(0, 5), '');
});
