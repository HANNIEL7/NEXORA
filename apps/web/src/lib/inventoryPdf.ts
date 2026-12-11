import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { STATUS_META, covText, type Row } from './types';

interface InventorySummary {
  totalSkus: number;
  totalUnits: number;
  critical: number;
  excess: number;
  immobilizedValue: number;
  avgCoverageDays: number;
}

export interface InventoryReport {
  businessName: string;
  segment?: string;
  summary: InventorySummary;
  rows: Row[];
  filters: { search: string; category: string; status: string; sort: string };
}

type Rgb = [number, number, number];
const COLORS: Record<'ink' | 'muted' | 'border' | 'surface' | 'primary' | 'accent' | 'danger', Rgb> = {
  ink: [15, 23, 42],
  muted: [100, 116, 139],
  border: [226, 232, 240],
  surface: [248, 250, 252],
  primary: [79, 70, 229],
  accent: [8, 145, 178],
  danger: [220, 38, 38],
};

const formatNumber = (value: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value);
const formatMoney = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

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
      if (!context) return reject(new Error('Não foi possível preparar a logo para o PDF.'));
      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('Não foi possível carregar a logo para o PDF.'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

function drawKpi(doc: jsPDF, x: number, y: number, width: number, label: string, value: string, accent: Rgb) {
  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(x, y, width, 24, 2.5, 2.5, 'FD');
  doc.setFillColor(...accent);
  doc.roundedRect(x, y, 2, 24, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text(label.toUpperCase(), x + 6, y + 7);
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.ink);
  doc.text(value, x + 6, y + 17);
}

export async function buildInventoryPdf(report: InventoryReport): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedAt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date());
  const logo = await logoDataUrl();

  doc.setProperties({
    title: `Inventario - ${report.businessName}`,
    subject: 'Relatório personalizado de estoque',
    author: 'Nexora',
  });

  doc.addImage(logo, 'PNG', 14, 11, 14, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...COLORS.ink);
  doc.text('NEXORA', 33, 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text('GESTAO DE ESTOQUE', 33, 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.accent);
  doc.text('RELATORIO DE INVENTARIO', pageWidth - 14, 16, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLORS.ink);
  doc.setFontSize(9);
  doc.text(report.businessName, pageWidth - 14, 22, { align: 'right' });
  doc.setTextColor(...COLORS.muted);
  doc.setFontSize(7);
  doc.text(report.segment ? `Segmento: ${report.segment}` : 'Relatorio personalizado Nexora', pageWidth - 14, 27, { align: 'right' });
  doc.text(`Gerado em ${generatedAt}`, pageWidth - 14, 32, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...COLORS.ink);
  doc.text('Inventario de produtos', 14, 42);

  const margin = 14;
  const gap = 4;
  const cardWidth = (pageWidth - margin * 2 - gap * 4) / 5;
  const cards = [
    { label: 'Total de produtos', value: `${formatNumber(report.summary.totalSkus)} SKUs`, color: COLORS.primary },
    { label: 'Unidades em estoque', value: formatNumber(report.summary.totalUnits), color: COLORS.accent },
    { label: 'Estoque critico', value: `${report.summary.critical} itens`, color: COLORS.danger },
    { label: 'Excesso de estoque', value: `${report.summary.excess} itens`, color: COLORS.primary },
    { label: 'Valor imobilizado', value: formatMoney(report.summary.immobilizedValue), color: COLORS.accent },
  ];
  cards.forEach((card, index) => drawKpi(doc, margin + index * (cardWidth + gap), 48, cardWidth, card.label, card.value, card.color));

  const filterParts = [
    report.filters.search ? `Busca: ${report.filters.search}` : '',
    report.filters.category ? `Categoria: ${report.filters.category}` : '',
    report.filters.status ? `Status: ${report.filters.status}` : '',
    `Ordem: ${report.filters.sort}`,
  ].filter(Boolean);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...COLORS.muted);
  doc.text(filterParts.join('   |   '), 14, 79);

  const body = report.rows.length
    ? report.rows.map((row) => [
      row.name,
      `#${row.sku}`,
      row.category,
      `${formatNumber(row.currentStock)} ${row.unit}`,
      `${formatNumber(row.minStock)} ${row.unit}`,
      covText(row.coverageDays),
      `${formatNumber(row.dailyDemand)} ${row.unit}/dia`,
      STATUS_META[row.status].label,
      `${formatNumber(row.suggestedOrder)} ${row.unit}`,
    ])
    : [['Nenhum produto encontrado para os filtros selecionados.', '', '', '', '', '', '', '', '']];

  autoTable(doc, {
    startY: 84,
    head: [['Produto', 'SKU', 'Categoria', 'Estoque', 'Minimo', 'Cobertura', 'Giro', 'Status', 'Reposicao sugerida']],
    body,
    margin: { left: 14, right: 14, top: 14, bottom: 17 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: 2.2,
      textColor: COLORS.ink,
      lineColor: COLORS.border,
      lineWidth: 0.15,
      overflow: 'linebreak',
    },
    headStyles: { fillColor: COLORS.primary, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7 },
    alternateRowStyles: { fillColor: COLORS.surface },
    columnStyles: {
      0: { cellWidth: 55 },
      1: { cellWidth: 22 },
      2: { cellWidth: 34 },
      3: { cellWidth: 26 },
      4: { cellWidth: 24 },
      5: { cellWidth: 26 },
      6: { cellWidth: 30 },
      7: { cellWidth: 25 },
      8: { cellWidth: 'auto' },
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
    doc.text(`NEXORA | ${report.businessName}`, 14, pageHeight - 6);
    doc.text(`Pagina ${page} de ${totalPages}`, pageWidth - 14, pageHeight - 6, { align: 'right' });
  }

  return doc;
}
