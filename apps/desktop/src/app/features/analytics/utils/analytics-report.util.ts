import type { AnalyticsReportFormat, AnalyticsReportPayload } from '../models/analytics.model';

export function formatAnalyticsReport(
  payload: AnalyticsReportPayload,
  format: AnalyticsReportFormat,
): string {
  switch (format) {
    case 'json':
      return JSON.stringify(payload, null, 2);
    case 'csv':
      return formatCsv(payload);
    case 'markdown':
      return formatMarkdown(payload);
  }
}

function formatCsv(payload: AnalyticsReportPayload): string {
  const columns = [
    'schemaVersion',
    'algorithmVersion',
    'exportedAt',
    'profileId',
    'periodDays',
    'gameSha256',
    'timezone',
    'sampleDays',
    'localDay',
    'exposures',
    'lookups',
    'reveals',
    'answers',
    'correctAnswers',
    'selfAssessments',
    'srsReviews',
  ];
  const metadata = [
    payload.schemaVersion,
    payload.algorithmVersion,
    payload.exportedAt,
    payload.profileId,
    payload.periodDays,
    payload.gameSha256 ?? '',
    payload.timezone,
    payload.daily.length,
  ];
  const rows = payload.daily.map((day) => [
    ...metadata,
    day.localDay,
    day.exposures,
    day.lookups,
    day.reveals,
    day.answers,
    day.correctAnswers,
    day.selfAssessments,
    day.srsReviews,
  ]);
  return [columns, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function formatMarkdown(payload: AnalyticsReportPayload): string {
  const { totals } = payload;
  const dailyRows = payload.daily.map(
    (row) =>
      `| ${escapeMarkdownCell(row.localDay)} | ${row.exposures} | ${row.lookups} | ${row.reveals} | ${row.answers} | ${row.correctAnswers} | ${row.srsReviews} |`,
  );
  return [
    '# Relatório de estudo',
    '',
    `- Perfil: ${escapeMarkdownCell(payload.profileId)}`,
    `- Período: ${payload.periodDays} dias`,
    `- Fuso do perfil: ${escapeMarkdownCell(payload.timezone)}`,
    `- Amostra: ${payload.daily.length} dias`,
    `- Algoritmo: ${escapeMarkdownCell(payload.algorithmVersion)}`,
    `- Exportado em: ${payload.exportedAt}`,
    '- Dados globais de diálogos não foram atribuídos a este perfil.',
    '',
    '## Totais',
    '',
    `- Exposições: ${totals.exposures}`,
    `- Consultas: ${totals.lookups}`,
    `- Ajuda revelada: ${totals.reveals}`,
    `- Respostas: ${totals.answers}`,
    `- Respostas corretas: ${totals.correct}`,
    `- Revisões SRS: ${totals.reviews}`,
    '',
    '| Dia local | Exposições | Consultas | Ajuda | Respostas | Corretas | Revisões SRS |',
    '|---|---:|---:|---:|---:|---:|---:|',
    ...(dailyRows.length ? dailyRows : ['| — | 0 | 0 | 0 | 0 | 0 | 0 |']),
  ].join('\n');
}

function escapeMarkdownCell(value: string): string {
  return value.replaceAll('|', '\\|').replace(/[\r\n]+/g, ' ');
}
