const enDateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'long' });
const zhDateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long' });

function formatDate(date: Date, locale: 'en' | 'zh' = 'en'): string {
  return (locale === 'zh' ? zhDateFormat : enDateFormat).format(date);
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Compact editorial date, e.g. "30 NOV 2026" (UTC) */
function formatStamp(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${day} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export { formatDate, formatStamp };
