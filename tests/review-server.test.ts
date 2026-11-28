import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createReviewServer } from '../scripts/review-server.mjs';

const md = `# 確認用URLリスト：大阪府 2027年3〜5月（PR #9）

## 1. 天神祭 / 動員数

A. 主催者発表のまま　B. 外す

- 出典：https://example.org/a
`;

let dir: string;
let base: string;
let close: () => void;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'review-'));
  writeFileSync(join(dir, 'osaka-2027-spring.md'), md);
  writeFileSync(join(dir, 'decisions.md'), '# 判断の記録\n');
  const server = createReviewServer(dir);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const { port } = server.address() as AddressInfo;
  base = `http://127.0.0.1:${port}`;
  close = () => server.close();
});
afterEach(() => close());

const post = (path: string, body: unknown, origin = base) =>
  fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) });

test('serves the page', async () => {
  const r = await fetch(base + '/');
  expect(r.status).toBe(200);
  expect(r.headers.get('content-type')).toContain('text/html');
});

test('lists files except decisions.md', async () => {
  const list = await (await fetch(base + '/api/lists')).json();
  expect(list).toEqual([{ name: 'osaka-2027-spring', title: '大阪府 2027年3〜5月（PR #9）', count: 1, answered: 0 }]);
});

test('round-trips answers', async () => {
  const r = await post('/api/lists/osaka-2027-spring/answers', { items: { '1': { choice: 'B', comment: 'x' } }, overall: '全体' });
  expect(r.status).toBe(200);
  const file = join(dir, 'osaka-2027-spring.answers.json');
  expect(existsSync(file)).toBe(true);
  expect(readFileSync(file, 'utf8').endsWith('}\n')).toBe(true);
  const doc = await (await fetch(base + '/api/lists/osaka-2027-spring')).json();
  expect(doc.items).toHaveLength(1);
  expect(doc.answers.items['1']).toEqual({ choice: 'B', comment: 'x' });
  expect(doc.answers.overall).toBe('全体');
  const list = await (await fetch(base + '/api/lists')).json();
  expect(list[0].answered).toBe(1);
});

test('rejects invalid answers', async () => {
  const r = await post('/api/lists/osaka-2027-spring/answers', { items: { '1': { choice: 'C' } } });
  expect(r.status).toBe(400);
});

test('rejects traversal, unknown names and foreign origin', async () => {
  expect((await fetch(base + '/api/lists/..%2Fx')).status).toBe(400);
  expect((await fetch(base + '/api/lists/decisions')).status).toBe(404);
  expect((await fetch(base + '/api/lists/nara-2027-spring')).status).toBe(404);
  const r = await post('/api/lists/osaka-2027-spring/answers', { items: {} }, 'https://evil.example');
  expect(r.status).toBe(403);
  expect(existsSync(join(dir, 'osaka-2027-spring.answers.json'))).toBe(false);
});

test('broken answers file opens empty', async () => {
  writeFileSync(join(dir, 'osaka-2027-spring.answers.json'), '{ broken');
  const doc = await (await fetch(base + '/api/lists/osaka-2027-spring')).json();
  expect(doc.answers).toEqual({ items: {}, overall: '' });
});

test('malformed percent-encoding is 400, foreign Host is 403', async () => {
  expect((await fetch(base + '/api/lists/%E0%A4%A')).status).toBe(400);
  const { request } = await import('node:http');
  const status = await new Promise<number>((resolve) => {
    const u = new URL(base);
    request({ host: u.hostname, port: u.port, path: '/api/lists', headers: { host: 'evil.example' } }, (res) => { res.resume(); resolve(res.statusCode ?? 0); }).end();
  });
  expect(status).toBe(403);
});

test('list response carries parser warnings', async () => {
  writeFileSync(join(dir, 'okinawa-2027-spring.md'), '# 確認用URLリスト：沖縄\n\n## 1. ok\n\nA. はい　B. いいえ\n\n## 2. 壊れ\n\nはい／いいえ\n');
  const doc = await (await fetch(base + '/api/lists/okinawa-2027-spring')).json();
  expect(doc.warnings).toEqual(['2. 壊れ']);
});
