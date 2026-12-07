import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import type { Row } from './types';

interface ReportPoint { date: string; value: number; lower?: number; upper?: number }

export interface ForecastReport {
  businessName: string;
  horizon: number;
  estimatedDemandPct: number;
  accuracy: number;
  overloadItems: number;
  history: ReportPoint[];
  forecast: ReportPoint[];
  rows: Row[];
}

type Rgb = [number, number, number];
const COLORS: Record<'ink' | 'muted' | 'border' | 'surface' | 'primary' | 'accent' | 'accentSoft', Rgb> = {
  ink: [15, 23, 42],
  muted: [100, 116, 139],
  border: [226, 232, 240],
  surface: [248, 250, 252],
  primary: [79, 70, 229],
  accent: [8, 145, 178],
  accentSoft: [207, 250, 253],
};

const STATUS: Record<Row['status'], string> = {
  critico: 'Critico',
  atencao: 'Atencao',
  saudavel: 'Saudavel',
  excesso: 'Excesso',
};

const ACTION: Record<Row['action'], string> = {
  ajustar_pedido: 'Ajustar pedido',
  antecipar_compra: 'Antecipar compra',
  manter: 'Manter',
  criar_oferta: 'Criar oferta',
};

const formatNumber = (value: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value);
const formatPercent = (value: number) => `${value >= 0 ? '+' : ''}${formatNumber(value)}%`;

function logoDataUrl(): Promise<string> {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">' +
    '<defs><linearGradient id="brand" x1="0" x2="1"><stop offset="0" stop-color="#6d4aff"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>' +
    '<rect width="128" height="128" rx="26" fill="url(#brand)"/>' +
    '<text x="64" y="94" text-anchor="middle" font-family="Arial,sans-serif" font-size="86" font-weight="800" fill="#fff">N</text></svg>';
  const image = new Image();

  return new Promise((resolve, reject) => {
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('Não foi possível preparar a logo para o PDF.'));
        return;
      }
      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('Não foi possível carregar a logo para o PDF.'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

function drawLogo(doc: jsPDF, logo: string, pageWidth: number) {
  doc.addImage(logo, 'PNG', 14, 12, 14, 14);
  doc.setFontSize(14);
  doc.setTextColor(...COLORS.ink);
  doc.text('NEXORA', 33, 19.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text('PREVISÃO E INTELIGÊNCIA', 33, 24.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.accent);
  doc.text('RELATÓRIO DE DEMANDA', pageWidth - 14, 17, { align: 'right' });
}

function drawKpi(doc: jsPDF, x: number, y: number, width: number, label: string, value: string, accent: readonly [number, number, number]) {
  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(x, y, width, 25, 2.5, 2.5, 'FD');
  doc.setFillColor(...accent);
  doc.roundedRect(x, y, 2, 25, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text(label.toUpperCase(), x + 6, y + 8);
  doc.setFontSize(12);
  doc.setTextColor(...COLORS.ink);
  doc.text(value, x + 6, y + 18);
}

function drawChart(doc: jsPDF, report: ForecastReport, y: number, pageWidth: number) {
  const plotX = 22;
  const plotY = y + 8;
  const plotWidth = pageWidth - 38;
  const plotHeight = 38;
  const points = [...report.history, ...report.forecast];
  const maximum = Math.max(1, ...points.flatMap((point) => [point.value, point.upper ?? point.value])) * 1.08;
  const xAt = (index: number) => plotX + (index / Math.max(1, points.length - 1)) * plotWidth;
  const yAt = (value: number) => plotY + plotHeight - (Math.max(0, value) / maximum) * plotHeight;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.ink);
  doc.text('Histórico e projeção diária', 14, y);

  for (const fraction of [0, 0.5, 1]) {
    const gridY = plotY + plotHeight * (1 - fraction);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.15);
    doc.line(plotX, gridY, plotX + plotWidth, gridY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...COLORS.muted);
    doc.text(formatNumber(maximum * fraction), plotX - 2, gridY + 1, { align: 'right' });
  }

  const historyPoints = report.history.map((point, index) => [xAt(index), yAt(point.value)] as const);
  doc.setDrawColor(...COLORS.primary);
  doc.setLineWidth(0.8);
  for (let index = 1; index < historyPoints.length; index++) {
    doc.line(...historyPoints[index - 1], ...historyPoints[index]);
  }

  if (report.forecast.length && report.history.length) {
    const forecastPoints = [
      historyPoints[historyPoints.length - 1],
      ...report.forecast.map((point, index) => [xAt(report.history.length + index), yAt(point.value)] as const),
    ];
    const boundaryX = xAt(report.history.length - 1);
    doc.setDrawColor(...COLORS.accent);
    doc.setLineDashPattern([1.5, 1], 0);
    doc.line(boundaryX, plotY, boundaryX, plotY + plotHeight);
    for (let index = 1; index < forecastPoints.length; index++) {
      doc.line(...forecastPoints[index - 1], ...forecastPoints[index]);
    }
    doc.setLineDashPattern([], 0);

    doc.setDrawColor(...COLORS.accentSoft);
    doc.setLineWidth(0.35);
    for (let index = 1; index < report.forecast.length; index++) {
      const previous = report.forecast[index - 1];
      const current = report.forecast[index];
      doc.line(xAt(report.history.length + index - 1), yAt(previous.upper ?? previous.value), xAt(report.history.length + index), yAt(current.upper ?? current.value));
      doc.line(xAt(report.history.length + index - 1), yAt(previous.lower ?? previous.value), xAt(report.history.length + index), yAt(current.lower ?? current.value));
    }
  }

  const legendY = plotY + plotHeight + 7;
  doc.setDrawColor(...COLORS.primary);
  doc.setLineWidth(0.8);
  doc.line(22, legendY, 29, legendY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...COLORS.muted);
  doc.text('Histórico', 31, legendY + 1);
  doc.setDrawColor(...COLORS.accent);
  doc.setLineDashPattern([1.5, 1], 0);
  doc.line(55, legendY, 62, legendY);
  doc.setLineDashPattern([], 0);
  doc.text(`Projeção ${report.horizon} dias`, 64, legendY + 1);
  doc.setDrawColor(...COLORS.accentSoft);
  doc.setLineWidth(0.8);
  doc.line(105, legendY, 112, legendY);
  doc.text('Faixa de confiança', 114, legendY + 1);
}

export async function buildForecastPdf(report: ForecastReport): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedAt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date());
  const forecastTotal = report.forecast.reduce((sum, point) => sum + point.value, 0);
  const logo = await logoDataUrl();

  doc.setProperties({
    title: 'Relatório de Previsão de Demanda - Nexora',
    subject: `Previsao de demanda para ${report.businessName}`,
    author: 'Nexora',
  });

  drawLogo(doc, logo, pageWidth);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.muted);
  doc.text(report.businessName, pageWidth - 14, 23, { align: 'right' });
  doc.text(`Gerado em ${generatedAt}`, pageWidth - 14, 28, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...COLORS.ink);
  doc.text('Previsao de Demanda', 14, 41);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.muted);
  doc.text(`Horizonte de ${report.horizon} dias - dados filtrados conforme a tela`, 14, 47);

  const margin = 14;
  const gap = 4;
  const cardWidth = (pageWidth - margin * 2 - gap * 3) / 4;
  const cards = [
    { label: `Demanda prevista (${report.horizon}d)`, value: `${formatNumber(forecastTotal)} un`, color: COLORS.primary },
    { label: 'Variação vs. período', value: formatPercent(report.estimatedDemandPct), color: COLORS.accent },
    { label: 'Precisão (backtest)', value: `${formatNumber(report.accuracy)}%`, color: COLORS.primary },
    { label: 'Itens em risco', value: String(report.overloadItems), color: COLORS.accent },
  ];
  cards.forEach((card, index) => drawKpi(doc, margin + index * (cardWidth + gap), 53, cardWidth, card.label, card.value, card.color));

  drawChart(doc, report, 88, pageWidth);

  const tableY = 151;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.ink);
  doc.text('Previsão detalhada por produto', 14, tableY);

  const body = report.rows.length
    ? report.rows.map((row) => [
      row.name,
      row.category,
      `${formatNumber(row.dailyDemand)} ${row.unit}/dia`,
      `${formatNumber(row.currentStock)} ${row.unit}`,
      row.inTransit > 0 ? `${formatNumber(row.inTransit)} ${row.unit}` : '-',
      row.coverageDays >= 99 ? '99+ dias' : `${formatNumber(row.coverageDays)} dias`,
      STATUS[row.status],
      ACTION[row.action],
    ])
    : [['Nenhum produto encontrado para os filtros selecionados.', '', '', '', '', '', '', '']];

  autoTable(doc, {
    startY: tableY + 4,
    head: [['Produto', 'Categoria', 'Demanda', 'Estoque', 'A caminho', 'Cobertura', 'Status', 'Recomendação']],
    body,
    margin: { left: 14, right: 14, top: 14, bottom: 17 },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 2, textColor: COLORS.ink, lineColor: COLORS.border, lineWidth: 0.15, overflow: 'linebreak' },
    headStyles: { fillColor: COLORS.primary, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7 },
    alternateRowStyles: { fillColor: COLORS.surface },
    columnStyles: {
      0: { cellWidth: 52 },
      1: { cellWidth: 29 },
      2: { cellWidth: 28 },
      3: { cellWidth: 24 },
      4: { cellWidth: 23 },
      5: { cellWidth: 26 },
      6: { cellWidth: 23 },
      7: { cellWidth: 'auto' },
    },
  });

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.2);
    doc.line(14, pageHeight - 11, pageWidth - 14, pageHeight - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.muted);
    doc.text('NEXORA - Previsão e Inteligência', 14, pageHeight - 6);
    doc.text(`Página ${page} de ${totalPages}`, pageWidth - 14, pageHeight - 6, { align: 'right' });
  }

  return doc;
}
