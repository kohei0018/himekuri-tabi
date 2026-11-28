// 確認用URLリスト（docs/data-review/<name>.md）の読み取りと、答えの検証。サーバーとテストで共有する

/**
 * @typedef {{ letter: string, text: string }} Choice
 * @typedef {{ label: string, url: string }} Link
 * @typedef {{ no: string, title: string, choices: Choice[], links: Link[], notes: string[] }} Item
 * @typedef {{ choice: string, comment: string }} Answer
 * @typedef {{ items: Record<string, Answer>, overall: string, saved_at: string }} Answers
 */

const CHOICE_LINE = /^[A-E]\.\s*/u;
const CHOICE_SPLIT = /(?:^|[\s　]+)([A-E])\.\s*/u;
const LINK_LINE = /^-\s*(.+?)\s*[：:]\s*(https?:\/\/\S+)\s*$/u;

/** @param {string} line @returns {Choice[]} */
function splitChoices(line) {
  // split with a capture group gives ['', 'A', 'text', 'B', 'text', ...]
  const parts = line.split(new RegExp(CHOICE_SPLIT.source, 'gu'));
  const out = [];
  for (let i = 1; i < parts.length; i += 2) out.push({ letter: parts[i], text: parts[i + 1].trim() });
  return out;
}

/** @param {string} md @returns {{ title: string, items: Item[] }} */
export function parseReviewMd(md) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  let title = '';
  /** @type {Item[]} */
  const items = [];
  /** @type {Item | null} */
  let cur = null;
  const flush = () => {
    if (cur && cur.choices.length) items.push(cur);
    cur = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!title && line.startsWith('# ')) {
      title = line.slice(2).replace(/^確認用URLリスト[：:]\s*/u, '').trim();
      continue;
    }
    const h = line.match(/^##\s+(\d+)\.\s*(.+)$/u);
    if (h) {
      flush();
      cur = { no: h[1], title: h[2].trim(), choices: [], links: [], notes: [] };
      continue;
    }
    if (line.startsWith('## ')) {
      flush();
      continue;
    }
    if (!cur) continue;
    if (CHOICE_LINE.test(line)) {
      cur.choices.push(...splitChoices(line));
      continue;
    }
    const l = line.match(LINK_LINE);
    if (l) cur.links.push({ label: l[1], url: l[2] });
    else if (line.startsWith('- ')) cur.notes.push(line.slice(2).trim());
  }
  flush();
  return { title, items };
}

/** @param {string} name */
export function isValidName(name) {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
}

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const optStr = (v) => v === undefined || typeof v === 'string';

/**
 * @param {unknown} body
 * @param {Item[]} items
 * @returns {{ ok: true, value: Answers } | { ok: false, error: string }}
 */
export function validateAnswers(body, items) {
  if (!isObj(body)) return { ok: false, error: '答えの形が違います' };
  const given = body.items ?? {};
  if (!isObj(given)) return { ok: false, error: 'items の形が違います' };
  if (!optStr(body.overall)) return { ok: false, error: 'overall は文字列' };
  const byNo = new Map(items.map((i) => [i.no, i]));
  /** @type {Record<string, Answer>} */
  const out = {};
  for (const [no, a] of Object.entries(given)) {
    const item = byNo.get(no);
    if (!item) return { ok: false, error: `${no}番の項目はありません` };
    if (!isObj(a) || !optStr(a.choice) || !optStr(a.comment)) return { ok: false, error: `${no}番の形が違います` };
    const choice = a.choice ?? '';
    if (choice && !item.choices.some((c) => c.letter === choice)) return { ok: false, error: `${no}番に ${choice} はありません` };
    out[no] = { choice, comment: a.comment ?? '' };
  }
  return { ok: true, value: { items: out, overall: body.overall ?? '', saved_at: new Date().toISOString() } };
}
