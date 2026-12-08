// Chart.js(전역 Chart)로 그리는 꺾은선그래프. 색은 CSS 변수에서 읽어 라이트/다크 모드를 따릅니다.
import { won, wonShort, ymLabel } from './format.js?v=20261208b';

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const charts = new Map();

function base() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 250 },
    interaction: { mode: 'index', intersect: false },
    layout: { padding: { top: 4, right: 8 } },
    elements: {
      line: { borderWidth: 2, tension: 0.25 },
      point: { radius: 0, hoverRadius: 5, hitRadius: 12, hoverBorderWidth: 2, hoverBorderColor: css('--surface-1') },
    },
    scales: {
      x: { grid: { display: false }, border: { color: css('--border') }, ticks: { color: css('--text-muted'), maxRotation: 0, autoSkipPadding: 12 } },
      y: {
        grid: { color: css('--grid') }, border: { display: false },
        ticks: {
          color: css('--text-muted'), maxTicksLimit: 6,
          // 눈금 간격이 좁으면 소수 자리를 늘려서 '7.4억'이 여러 번 나오지 않게
          callback: (v, i, ticks) => {
            const step = ticks.length > 1 ? Math.abs(ticks[1].value - ticks[0].value) : 1e8;
            if (Math.abs(v) < 1e8 || step >= 1e8) return wonShort(v);
            const digits = Math.min(4, Math.max(1, Math.ceil(-Math.log10(step / 1e8))));
            return `${(v / 1e8).toFixed(digits)}억`;
          },
        },
      },
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: css('--surface-3'), titleColor: css('--text-primary'), bodyColor: css('--text-secondary'),
        borderColor: css('--border'), borderWidth: 1, padding: 10, boxPadding: 4, usePointStyle: true,
        callbacks: { label: (c) => ` ${c.dataset.label}  ${won(c.parsed.y)}` },
      },
    },
  };
}

// 마우스/손가락 위치에 세로 안내선
const crosshair = {
  id: 'crosshair',
  afterDatasetsDraw(chart) {
    const a = chart.tooltip?.getActiveElements?.();
    if (!a?.length) return;
    const { ctx, chartArea } = chart;
    ctx.save();
    ctx.strokeStyle = css('--border');
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(a[0].element.x, chartArea.top);
    ctx.lineTo(a[0].element.x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

// 화면을 다시 그릴 때(저장 직후 등) 같은 내용이면 그래프가 처음부터 다시 움직이지 않게
const lastData = new Map();
function draw(canvas, config) {
  if (!window.Chart || !canvas) return;
  charts.get(canvas.id)?.destroy();
  const sig = JSON.stringify(config.data, (k, v) => (typeof v === 'function' ? String(v) : v));
  const same = lastData.get(canvas.id) === sig;
  lastData.set(canvas.id, sig);
  const options = same ? { ...config.options, animation: false } : config.options;
  charts.set(canvas.id, new window.Chart(canvas, { ...config, options, plugins: [crosshair] }));
}

export function projectionChart(canvas, points) {
  const series = [
    ['저축액', (p) => p.savings + p.stocks, '--series-1'],
    ['대출잔액', (p) => p.debts, '--series-2'],
    ['총자산', (p) => p.net, '--series-3'],
  ];
  draw(canvas, {
    type: 'line',
    data: {
      labels: points.map((p) => (p.label === '현재' ? '현재' : `${p.year}`)),
      datasets: series.map(([label, get, color]) => ({
        label, data: points.map(get),
        borderColor: css(color), backgroundColor: css(color), pointBackgroundColor: css(color),
      })),
    },
    options: {
      ...base(),
      plugins: {
        ...base().plugins,
        tooltip: { ...base().plugins.tooltip, callbacks: { ...base().plugins.tooltip.callbacks, title: (c) => (c[0].label === '현재' ? '지금' : `${c[0].label}년 말`) } },
      },
    },
  });
}

/** 자산 추이: 총자산 한 줄. 손을 대면 그날의 저축액·주택·대출잔액도 */
export function trendChart(canvas, points, mode = 'day') {
  const prevWord = { day: '전일', month: '전월', year: '전년' }[mode];
  const sgn = (v) => `${v >= 0 ? '+' : '−'}${won(Math.abs(v))}`;
  const color = css('--series-1'); // 주택 실거래가 추이와 같은 모양 (같은 색·점·직선, 채우기 없음)
  draw(canvas, {
    type: 'line',
    data: {
      labels: points.map((p) => p.label),
      datasets: [{
        label: '총자산', data: points.map((p) => p.net), spanGaps: true,
        borderColor: color, backgroundColor: color, pointBackgroundColor: color,
        pointRadius: 3, pointBorderColor: css('--surface-1'), pointBorderWidth: 2,
        // 추정한 달: 흐린 점, 점선
        ...(points.some((p) => p.est) ? {
          pointBackgroundColor: points.map((p) => (p.est ? `${color}66` : color)),
          segment: { borderDash: (c) => (points[c.p0DataIndex]?.est || points[c.p1DataIndex]?.est ? [5, 4] : undefined) },
        } : {}),
      }],
    },
    options: {
      ...base(),
      plugins: {
        ...base().plugins,
        tooltip: {
          ...base().plugins.tooltip,
          callbacks: {
            label: (c) => ` 총자산${points[c.dataIndex]?.est ? '(추정)' : ''}  ${won(c.parsed.y)}`,
            afterBody: (c) => {
              const p = points[c[0].dataIndex];
              const lines = [];
              // 그 기간에 얼마나 움직였고, 무엇 때문인지
              if (p.diff) {
                lines.push(`${prevWord} 대비 ${sgn(p.diff.net)}`);
                for (const [k, v] of [['  주식(환율 포함)', p.diff.stocks], ['  저축·현금', p.diff.cash], ['  주택', p.diff.homes], ['  대출잔액', p.diff.debts]]) if (v) lines.push(`${k} ${sgn(v)}`);
              }
              if (p.savings != null) lines.push('', `저축액 ${won(p.savings)}${p.est && p.stocks ? ` (주식 원금 ${won(p.stocks)} 포함)` : ''}`, `주택 ${won(p.homes)}`, `대출잔액 ${won(p.debts)}`);
              return lines;
            },
          },
        },
      },
    },
  });
}

/** 몸무게: 날짜별 한 줄 + 목표 체중 점선 */
export function weightChart(canvas, points, goal = 0) {
  const color = css('--series-1');
  const datasets = [{
    label: '몸무게', data: points.map((p) => p.kg), spanGaps: true,
    borderColor: color, backgroundColor: color, pointBackgroundColor: color,
    pointRadius: points.length > 60 ? 0 : 3, pointBorderColor: css('--surface-1'), pointBorderWidth: 2,
  }];
  if (goal) datasets.push({ label: '목표', data: points.map(() => goal), borderColor: css('--series-2'), borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0, pointHoverRadius: 0 });
  const o = base();
  o.scales.y.ticks.callback = (v) => `${Math.round(v * 100) / 100}kg`;
  o.plugins.tooltip.callbacks = { label: (c) => ` ${c.dataset.label}  ${c.parsed.y}kg` };
  draw(canvas, { type: 'line', data: { labels: points.map((p) => `${Number(p.date.slice(5, 7))}.${Number(p.date.slice(8))}`), datasets }, options: o });
}

export function homeChart(canvas, monthly) {
  draw(canvas, {
    type: 'line',
    data: {
      labels: monthly.map((m) => m.ym.slice(2).replace('-', '.')),
      datasets: [{
        label: '월별 실거래 중앙값', data: monthly.map((m) => m.median), spanGaps: true,
        borderColor: css('--series-1'), backgroundColor: css('--series-1'), pointBackgroundColor: css('--series-1'),
        pointRadius: 3, pointBorderColor: css('--surface-1'), pointBorderWidth: 2,
      }],
    },
    options: {
      ...base(),
      plugins: {
        ...base().plugins,
        tooltip: {
          ...base().plugins.tooltip,
          callbacks: {
            title: (c) => ymLabel(monthly[c[0].dataIndex].ym),
            label: (c) => ` 중앙값 ${won(c.parsed.y)} (${monthly[c.dataIndex].count}건)`,
          },
        },
      },
    },
  });
}

export function redrawAll() {
  // 다크/라이트 전환 시 색을 다시 읽어야 해서, 화면 쪽에서 다시 그리도록 신호만 줍니다.
  charts.forEach((c) => c.destroy());
  charts.clear();
  lastData.clear();
}
