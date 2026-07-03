import fs from 'fs';
import path from 'path';
import { DEFAULT_QUOTE_TEMPLATE, type QuoteTemplate } from './quote-render';

// ───────── เก็บแม่แบบใบเสนอราคา (data/quote-template.json) ─────────
const DIR = path.join(process.cwd(), 'data');
const FILE = path.join(DIR, 'quote-template.json');

function ensure() { if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true }); }

export function getQuoteTemplate(): QuoteTemplate {
  ensure();
  try {
    const t = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Partial<QuoteTemplate>;
    return { ...DEFAULT_QUOTE_TEMPLATE, ...t };
  } catch {
    return { ...DEFAULT_QUOTE_TEMPLATE };
  }
}

export function saveQuoteTemplate(t: Partial<QuoteTemplate>): QuoteTemplate {
  ensure();
  const merged: QuoteTemplate = {
    header: String(t.header ?? DEFAULT_QUOTE_TEMPLATE.header).slice(0, 2000),
    itemFormat: String(t.itemFormat ?? DEFAULT_QUOTE_TEMPLATE.itemFormat).slice(0, 500),
    totalFormat: String(t.totalFormat ?? DEFAULT_QUOTE_TEMPLATE.totalFormat).slice(0, 500),
    footer: String(t.footer ?? DEFAULT_QUOTE_TEMPLATE.footer).slice(0, 2000),
  };
  fs.writeFileSync(FILE, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}
