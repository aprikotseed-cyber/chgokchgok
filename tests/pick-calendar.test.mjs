import test from 'node:test';
import assert from 'node:assert/strict';
import { pickCalendar, parseEventInput } from '../js/agenda.js';

const now = new Date(2026, 10, 9, 10, 0); // 월
const cals = ['Work', 'Life', 'Exercise', 'Cherish', 'Birthday'].map((name) => ({ name }));
const kw = [{ word: '라스런', cal: 'Life' }, { word: '삼남매', cal: 'Cherish' }];

test('캘린더: 말한 이름이 먼저', () => {
  assert.deepEqual(pickCalendar('라이프에 금요일 7시 회의', cals), { text: '금요일 7시 회의', calName: 'Life' });
  assert.deepEqual(pickCalendar('Work 캘린더에 내일 상담', cals), { text: '내일 상담', calName: 'Work' });
  assert.deepEqual(pickCalendar('내일 3시 상담 work 캘린더에', cals), { text: '내일 3시 상담', calName: 'Work' });
  assert.equal(pickCalendar('내일 학교에 가기', cals).calName, ''); // 캘린더 이름이 아니면 그대로
});

test('캘린더: 나만의 낱말 → 기본 규칙', () => {
  assert.equal(parseEventInput('금요일 7시 라스런회의', now, cals, kw).calName, 'Life'); // '회의'여도 Life
  assert.equal(parseEventInput('토요일 삼남매 저녁', now, cals, kw).calName, 'Cherish');
  assert.equal(parseEventInput('목요일 협의회', now, cals, kw).calName, 'Work');
  const e = parseEventInput('라이프에 내일 오후 3시 학교 회의', now, cals, kw);
  assert.deepEqual([e.title, e.date, e.time, e.calName], ['학교 회의', '2026-11-10', '15:00', 'Life']);
});

test('단축어 종류: 글자·이모지 모두', async () => {
  const { inboxKind } = await import('../js/agenda.js');
  assert.deepEqual(['일정', '🗓️', '🗓', '📅 일정', '할일', '☑️', '✅', '📝', '메모', '🗒️', ''].map(inboxKind),
    ['event', 'event', 'event', 'event', 'task', 'task', 'task', 'memo', 'memo', 'memo', 'memo']);
  assert.equal(inboxKind('🗓️\n☑️\n📝'), 'mixed'); // 목록 전체가 오면 알아채기
});

test('쉼표로 나눠 쓰기 · #캘린더 · @장소', () => {
  const now = new Date(2026, 11, 21, 10);
  const cals = ['Exercise', 'Cherish', 'Birthday', 'Work', 'Life'].map((name, i) => ({ id: `c${i}`, name }));
  const p = (t) => parseEventInput(t, now, cals);
  const a = p('12월 22일, 오후 3~5시, @야탑유스센터 1층 청년이봄, 진로성과공유회, #Work');
  assert.deepEqual([a.title, a.date, a.time, a.endTime, a.allDay, a.location, a.calName], ['진로성과공유회', '2026-12-22', '15:00', '17:00', false, '야탑유스센터 1층 청년이봄', 'Work']);
  const b = p('12월 22일, 17시~19시, 장소 야탑유스센터, 진로성과공유회, Work');
  assert.deepEqual([b.title, b.time, b.endTime, b.location, b.calName], ['진로성과공유회', '17:00', '19:00', '야탑유스센터', 'Work']);
  assert.equal(p('금요일 7시 헬스 #life').calName, 'Life');
  assert.equal(p('내일 3시 상담 @본관 201호').location, '본관 201호');
  const c = p('12/31 송년회, 업무 캘린더');
  assert.deepEqual([c.title, c.allDay, c.calName], ['송년회', true, 'Work']);
  assert.equal(p('내일 #해시태그 모임').title, '#해시태그 모임'); // 캘린더 이름이 아니면 그대로
});

test('괄호로 덧붙인 말은 제목에 그대로, 요일 괄호만 풀어요', () => {
  const now = new Date(2026, 11, 29, 10);
  const cals = ['Work', 'Life', 'Study'].map((name, i) => ({ id: `c${i}`, name }));
  const a = parseEventInput('1월 7일, 오전 9시 30분~12시 20분, AI 기반 코딩(학회), #study, @자연과학강의동 406호.', now, cals);
  assert.deepEqual([a.title, a.date, a.time, a.endTime, a.calName, a.location], ['AI 기반 코딩(학회)', '2027-01-07', '09:30', '12:20', 'Study', '자연과학강의동 406호']);
  const b = parseEventInput('12월 31일(목) 송년회', now, cals);
  assert.deepEqual([b.title, b.date], ['송년회', '2026-12-31']);
  assert.equal(parseEventInput('31일(목요일) 회의 (대면)', now, cals).title, '회의 (대면)');
});
