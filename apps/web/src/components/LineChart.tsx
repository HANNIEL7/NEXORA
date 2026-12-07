import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { dayMonth } from '../lib/format';

export interface Pt { date: string; value: number; lower?: number; upper?: number }

const DEFAULT_W = 760, H = 300, PAD = { l: 44, r: 16, t: 16, b: 30 };

/** Arredonda o teto do eixo para um número "bonito" (1, 1,2, 1,6, 2, 2,4, 3… × 10ⁿ) → marcações como 0, 300, 600, 900. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  // passos divisíveis por 4, para as 4 faixas do eixo caírem em números inteiros
  const step = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find((c) => f <= c) ?? 10;
  return step * exp;
}

export function nearestPointIndex(chartX: number, pointCount: number, chartWidth = DEFAULT_W): number {
  if (pointCount <= 1) return 0;
  const ratio = (chartX - PAD.l) / (chartWidth - PAD.l - PAD.r);
  return Math.max(0, Math.min(pointCount - 1, Math.round(ratio * (pointCount - 1))));
}

/** Curva suave (Catmull-Rom → Bézier) passando por todos os pontos. */
function smooth(pts: [number, number][]): string {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const t = 0.18;
    d += ` C${p1[0] + (p2[0] - p0[0]) * t},${p1[1] + (p2[1] - p0[1]) * t} ${p2[0] - (p3[0] - p1[0]) * t},${p2[1] - (p3[1] - p1[1]) * t} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/**
 * Gráfico de linha + previsão tracejada + faixa de confiança, em SVG puro (sem biblioteca).
 * Histórico e previsão compartilham o mesmo eixo X: o ponto "hoje" é o último do histórico.
 */
export function LineChart({ history, forecast, compare, fmtY, unit = '', showBand = false, height = 300, label }: { history: Pt[]; forecast: Pt[]; compare?: Pt[]; fmtY?: (v: number) => string; unit?: string; showBand?: boolean; height?: number; label: string }) {
  const gid = useId().replace(/:/g, '');
  const chartRef = useRef<HTMLDivElement>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [chartWidth, setChartWidth] = useState(DEFAULT_W);

  useEffect(() => {
    const element = chartRef.current;
    if (!element) return;
    const resizeObserver = new ResizeObserver(() => {
      const nextWidth = Math.round(element.getBoundingClientRect().width);
      if (nextWidth > 0) setChartWidth(nextWidth);
    });
    resizeObserver.observe(element);
    const initialWidth = Math.round(element.getBoundingClientRect().width);
    if (initialWidth > 0) setChartWidth(initialWidth);
    return () => resizeObserver.disconnect();
  }, []);

  const g = useMemo(() => {
    const all = [...history, ...forecast];
    const n = all.length;
    const vals = [...all, ...(compare ?? [])].flatMap((p) => [p.value, p.lower ?? p.value, p.upper ?? p.value]);
    const max = niceMax(Math.max(1, ...vals) * 1.05);
    const min = 0;
    const x = (i: number) => PAD.l + (i / Math.max(1, n - 1)) * (chartWidth - PAD.l - PAD.r);
    const y = (v: number) => PAD.t + (1 - (v - min) / (max - min)) * (H - PAD.t - PAD.b);
    const cPts = (compare ?? []).map((p, i) => [x(i), y(p.value)] as [number, number]);
    const hPts = history.map((p, i) => [x(i), y(p.value)] as [number, number]);
    const last = hPts[hPts.length - 1];
    const fPts = [last, ...forecast.map((p, i) => [x(history.length + i), y(p.value)] as [number, number])];
    const upper = forecast.map((p, i) => [x(history.length + i), y(p.upper ?? p.value)] as [number, number]);
    const lower = forecast.map((p, i) => [x(history.length + i), y(p.lower ?? p.value)] as [number, number]);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: max * f, y: y(max * f) }));
    const xl = [0, Math.floor((history.length - 1) / 2), history.length - 1, n - 1].filter((v, i, a) => a.indexOf(v) === i);
    return { cPts, hPts, fPts, upper, lower, ticks, last, all, xl, x, y, baseY: y(0) };
  }, [history, forecast, compare, chartWidth]);

  if (history.length < 2) return <div className="muted">Sem dados suficientes.</div>;
  const area = `${smooth(g.hPts)} L${g.hPts[g.hPts.length - 1][0]},${g.baseY} L${g.hPts[0][0]},${g.baseY} Z`;
  const band = showBand && forecast.length ? `M${g.last[0]},${g.last[1]} ${smooth([g.last, ...g.upper]).slice(1)} L${[...g.lower].reverse().map((p) => p.join(',')).join(' L')} L${g.last[0]},${g.last[1]} Z` : '';
  const end = g.fPts[g.fPts.length - 1];
  const activeIndex = hoverIndex === null ? null : Math.min(hoverIndex, g.all.length - 1);
  const activePoint = activeIndex === null ? null : g.all[activeIndex];
  const activeX = activeIndex === null ? 0 : g.x(activeIndex);
  const activeY = activePoint ? g.y(activePoint.value) : 0;
  const isForecast = activeIndex !== null && activeIndex >= history.length;
  const formatValue = (value: number) => fmtY?.(value) ?? `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value)}${unit ? ` ${unit}` : ''}`;
  const tooltipLines = activePoint && activeIndex !== null
    ? [
      `${activeIndex === history.length - 1 ? 'Hoje' : dayMonth(activePoint.date)}${activeIndex === history.length - 1 ? ` - ${dayMonth(activePoint.date)}` : ''}`,
      `${isForecast ? 'Projeção' : 'Realizado'}: ${formatValue(activePoint.value)}`,
      ...(compare?.[activeIndex] ? [`Período anterior: ${formatValue(compare[activeIndex].value)}`] : []),
      ...(isForecast && showBand ? [`Faixa: ${formatValue(activePoint.lower ?? activePoint.value)} a ${formatValue(activePoint.upper ?? activePoint.value)}`] : []),
    ]
    : [];
  const tooltipWidth = Math.min(166, Math.max(100, chartWidth - PAD.l - PAD.r - 8));
  const tooltipHeight = tooltipLines.length * 13 + 10;
  const tooltipX = Math.max(PAD.l, Math.min(chartWidth - PAD.r - tooltipWidth, activeX > chartWidth / 2 ? activeX - tooltipWidth - 12 : activeX + 12));
  const tooltipY = activeY > PAD.t + tooltipHeight + 12
    ? activeY - tooltipHeight - 12
    : Math.min(H - PAD.b - tooltipHeight, activeY + 12);
  const ariaValue = activePoint
    ? `${activeIndex === history.length - 1 ? 'Hoje' : activePoint.date}: ${isForecast ? 'projeção' : 'realizado'} ${formatValue(activePoint.value)}`
    : 'Use as setas para percorrer os dias';

  return (
    <div ref={chartRef} className="line-chart-wrap">
    <svg viewBox={`0 0 ${chartWidth} ${H}`} width="100%" height={height} preserveAspectRatio="none" className="line-chart-svg" role="group" aria-label={label}>
      <defs>
        <linearGradient id={`a${gid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-area-top)" /><stop offset="100%" stopColor="var(--chart-area-top)" stopOpacity="0" /></linearGradient>
      </defs>
      {g.ticks.map((t) => (
        <g key={t.v}>
          <line x1={PAD.l} x2={chartWidth - PAD.r} y1={t.y} y2={t.y} stroke="var(--chart-grid)" strokeDasharray="3 4" />
          <text x={PAD.l - 8} y={t.y + 4} textAnchor="end" fontSize="11" fill="var(--text-subtle)">{fmtY ? fmtY(t.v) : `${Math.round(t.v)}${unit}`}</text>
        </g>
      ))}
      {g.cPts.length > 1 && <path d={smooth(g.cPts)} fill="none" stroke="var(--text-subtle)" strokeWidth="1.8" strokeDasharray="4 4" opacity="0.8" />}
      <path d={area} fill={`url(#a${gid})`} />
      {band && <path d={band} fill="var(--accent-soft)" />}
      <path d={smooth(g.hPts)} fill="none" stroke="var(--chart-line)" strokeWidth="2.5" strokeLinecap="round" />
      {forecast.length > 0 && <>
        <line x1={g.last[0]} x2={g.last[0]} y1={PAD.t} y2={g.baseY} stroke="var(--chart-forecast)" strokeDasharray="4 4" opacity="0.7" />
        <path d={smooth(g.fPts)} fill="none" stroke="var(--chart-forecast)" strokeWidth="2.5" strokeDasharray="6 5" strokeLinecap="round" />
        <circle cx={end[0]} cy={end[1]} r="5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
      </>}
      <circle cx={g.last[0]} cy={g.last[1]} r="5" fill="var(--surface)" stroke="var(--chart-forecast)" strokeWidth="2.5" />
      {g.xl.map((i) => {
        const p = g.all[i];
        const isToday = i === history.length - 1;
        return <text key={i} x={g.x(i)} y={H - 8} textAnchor={i === g.all.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'} fontSize="11" fontWeight={isToday ? 700 : 400} fill={isToday ? 'var(--text)' : 'var(--text-subtle)'}>{isToday ? 'Hoje' : dayMonth(p.date)}</text>;
      })}
      <rect
        x={PAD.l}
        y={PAD.t}
        width={chartWidth - PAD.l - PAD.r}
        height={H - PAD.t - PAD.b}
        fill="transparent"
        pointerEvents="all"
        tabIndex={0}
        role="slider"
        aria-label="Explorar valores do gráfico"
        aria-valuemin={1}
        aria-valuemax={g.all.length}
        aria-valuenow={(activeIndex ?? 0) + 1}
        aria-valuetext={ariaValue}
        onFocus={() => setHoverIndex(0)}
        onBlur={() => setHoverIndex(null)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            setHoverIndex((current) => {
              if (event.key === 'Home') return 0;
              if (event.key === 'End') return g.all.length - 1;
              return Math.max(0, Math.min(g.all.length - 1, (current ?? 0) + (event.key === 'ArrowRight' ? 1 : -1)));
            });
          }
        }}
        onPointerMove={(event) => {
          const svg = event.currentTarget.ownerSVGElement;
          const matrix = svg?.getScreenCTM();
          if (!svg || !matrix) return;
          const point = svg.createSVGPoint();
          point.x = event.clientX;
          point.y = event.clientY;
          setHoverIndex(nearestPointIndex(point.matrixTransform(matrix.inverse()).x, g.all.length, chartWidth));
        }}
        onPointerLeave={() => setHoverIndex(null)}
      />
      {activePoint && activeIndex !== null && (
        <g pointerEvents="none">
          <line x1={activeX} x2={activeX} y1={PAD.t} y2={g.baseY} stroke="var(--text-subtle)" strokeDasharray="3 4" opacity="0.7" />
          <circle cx={activeX} cy={activeY} r="4" fill={isForecast ? 'var(--accent)' : 'var(--chart-line)'} stroke="var(--surface)" strokeWidth="2" />
          <g>
            <rect x={tooltipX} y={tooltipY} width={tooltipWidth} height={tooltipHeight} rx="8" fill="var(--surface)" stroke="var(--border-strong)" />
            {tooltipLines.map((line, index) => (
              <text key={line} x={tooltipX + 9} y={tooltipY + 15 + index * 13} fontSize={index === 0 ? 10 : 9} fontWeight={index === 0 ? 700 : 400} fill={index === 0 ? 'var(--text)' : 'var(--text-soft)'}>{line}</text>
            ))}
          </g>
        </g>
      )}
    </svg>
    </div>
  );
}
