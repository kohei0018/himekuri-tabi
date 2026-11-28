import { readFileSync } from 'node:fs';
import { parseReviewMd, isValidName, validateAnswers } from '../scripts/review/lib.mjs';

const sample = `# 確認用URLリスト：京都府 2027年3〜5月（PR #1）

前書きの文。

- 「場所」のリンクは地図で開きます

---

## 1. 葵祭 / 公式サイトのURL

A. 京都市観光協会の葵祭ページのまま　B. 下鴨神社のトップページに変える

- A の候補：https://ja.kyoto.travel/event/major/aoi/
- B の候補：https://www.shimogamo-jinja.or.jp/
- 参考（動員35,000人・京都府警）：https://www.nikkei.com/article/DGXZQOUF151E30V10C24A5000000/
- PDF は開くとダウンロードになることがあります

## 2. 三船祭 / 動員数

A. 「推計」にする　B. 「報道」のまま　C. 外す

- 出典: https://www.japan.travel/tw/spot/74/

## メモ

- 選択肢のない節
`;

test('parses items, choices split by full-width space, links and notes', () => {
  const doc = parseReviewMd(sample);
  expect(doc.title).toBe('京都府 2027年3〜5月（PR #1）');
  expect(doc.items).toHaveLength(2);
  const [one, two] = doc.items;
  expect(one.no).toBe('1');
  expect(one.title).toBe('葵祭 / 公式サイトのURL');
  expect(one.choices).toEqual([
    { letter: 'A', text: '京都市観光協会の葵祭ページのまま' },
    { letter: 'B', text: '下鴨神社のトップページに変える' },
  ]);
  expect(one.links).toHaveLength(3);
  expect(one.links[0]).toEqual({ label: 'A の候補', url: 'https://ja.kyoto.travel/event/major/aoi/' });
  expect(one.notes).toEqual(['PDF は開くとダウンロードになることがあります']);
  expect(two.choices.map((c: { letter: string }) => c.letter)).toEqual(['A', 'B', 'C']);
  expect(two.links[0]).toEqual({ label: '出典', url: 'https://www.japan.travel/tw/spot/74/' });
});

test('skips sections without choices', () => {
  const doc = parseReviewMd(sample);
  expect(doc.items.map((i: { title: string }) => i.title)).not.toContain('メモ');
});

test('parses the real Kyoto list', () => {
  const doc = parseReviewMd(readFileSync('docs/data-review/kyoto-2027-spring.md', 'utf8'));
  expect(doc.items).toHaveLength(13);
  for (const i of doc.items) expect(i.choices.length).toBeGreaterThanOrEqual(2);
});

test('rejects bad names', () => {
  for (const n of ['../x', 'Kyoto', 'a/b', '', 'a..b', 'decisions.answers']) expect(isValidName(n)).toBe(false);
  expect(isValidName('osaka-2027-spring')).toBe(true);
});

test('validates answers', () => {
  const { items } = parseReviewMd(sample);
  expect(validateAnswers({ items: { '9': { choice: 'A' } } }, items).ok).toBe(false);
  expect(validateAnswers({ items: { '1': { choice: 'C' } } }, items).ok).toBe(false);
  expect(validateAnswers({ items: { '1': { choice: 'A', comment: 1 } } }, items).ok).toBe(false);
  expect(validateAnswers(null, items).ok).toBe(false);
  const r = validateAnswers({ items: { '1': { choice: 'B', comment: 'なぜ？' }, '2': { choice: '' } }, overall: '全体' }, items);
  if (!r.ok) throw new Error(r.error);
  expect(r.value.items['1']).toEqual({ choice: 'B', comment: 'なぜ？' });
  expect(r.value.items['2']).toEqual({ choice: '', comment: '' });
  expect(r.value.overall).toBe('全体');
  expect(Number.isNaN(Date.parse(r.value.saved_at))).toBe(false);
});

test('accepts full-width numbers, periods and letters', () => {
  const doc = parseReviewMd('# x\n\n## １．全角\n\nＡ．はい　Ｂ．いいえ\n\n## 2. 半角\n\nA. はい　B. いいえ\n');
  expect(doc.items.map((i: { no: string }) => i.no)).toEqual(['1', '2']);
  expect(doc.items[0].choices).toEqual([{ letter: 'A', text: 'はい' }, { letter: 'B', text: 'いいえ' }]);
  expect(doc.warnings).toEqual([]);
});

test('warns about numbered sections that produced no item', () => {
  const doc = parseReviewMd('# x\n\n## 1. 選択肢なし\n\n- メモ\n\n## 2. ok\n\nA. はい　B. いいえ\n\n## メモ\n');
  expect(doc.items).toHaveLength(1);
  expect(doc.warnings).toEqual(['1. 選択肢なし']);
});
