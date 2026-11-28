// 管理者用の選択ページ。`npm run review` → http://localhost:4400
// このPCだけで使う（127.0.0.1 で待ち受け、ほかのサイトからの書き込みは Origin で拒否）
import http from 'node:http';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseReviewMd, isValidName, validateAnswers } from './review/lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = 4400;
const MAX_BODY = 1024 * 1024;
const SKIP = new Set(['decisions']);

const LOCAL_HOST = /^(127\.0\.0\.1|localhost)(:\d+)?$/;

/** @param {http.ServerResponse} res @param {number} status @param {unknown} body */
function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

/** @param {http.IncomingMessage} req @returns {Promise<string>} */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** @param {string} dir */
export function createReviewServer(dir) {
  const mdPath = (name) => join(dir, `${name}.md`);
  const answersPath = (name) => join(dir, `${name}.answers.json`);

  async function loadDoc(name) {
    if (!isValidName(name) || SKIP.has(name)) return null;
    try {
      return parseReviewMd(await readFile(mdPath(name), 'utf8'));
    } catch {
      return null;
    }
  }

  async function loadAnswers(name) {
    try {
      const a = JSON.parse(await readFile(answersPath(name), 'utf8'));
      if (a && typeof a === 'object' && a.items && typeof a.items === 'object') return { items: a.items, overall: a.overall ?? '', saved_at: a.saved_at };
    } catch {}
    return { items: {}, overall: '' };
  }

  async function handle(req, res) {
    const host = req.headers.host ?? '';
    if (!LOCAL_HOST.test(host)) return json(res, 403, { error: 'このPCからだけ開けます' });
    const url = new URL(req.url ?? '/', `http://${host}`);
    const path = url.pathname;

    if (req.method === 'GET' && path === '/') {
      const html = await readFile(join(HERE, 'review', 'page.html'));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(html);
    }

    if (req.method === 'GET' && path === '/api/lists') {
      const files = (await readdir(dir)).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
      const out = [];
      for (const name of files.sort()) {
        const doc = await loadDoc(name);
        if (!doc || !doc.items.length) continue;
        const a = await loadAnswers(name);
        const answered = doc.items.filter((i) => a.items[i.no]?.choice).length;
        out.push({ name, title: doc.title, count: doc.items.length, answered });
      }
      return json(res, 200, out);
    }

    const m = path.match(/^\/api\/lists\/([^/]+)(\/answers)?$/);
    if (m) {
      let name = '';
      try {
        name = decodeURIComponent(m[1]);
      } catch {}
      if (!isValidName(name)) return json(res, 400, { error: '名前が正しくありません' });
      const doc = await loadDoc(name);
      if (!doc) return json(res, 404, { error: 'リストがありません' });

      if (req.method === 'GET' && !m[2]) {
        const a = await loadAnswers(name);
        return json(res, 200, { name, title: doc.title, items: doc.items, warnings: doc.warnings, answers: { items: a.items, overall: a.overall } });
      }

      if (req.method === 'POST' && m[2]) {
        const origin = req.headers.origin;
        if (origin !== undefined && origin !== `http://${host}`) return json(res, 403, { error: 'ほかのサイトからは保存できません' });
        let body;
        try {
          body = JSON.parse(await readBody(req));
        } catch {
          return json(res, 400, { error: '答えを読めませんでした' });
        }
        const r = validateAnswers(body, doc.items);
        if (!r.ok) return json(res, 400, { error: r.error });
        await writeFile(answersPath(name), JSON.stringify(r.value, null, 2) + '\n', 'utf8');
        return json(res, 200, { ok: true, saved_at: r.value.saved_at });
      }
    }

    json(res, 404, { error: 'ありません' });
  }

  return http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      console.error(e);
      if (!res.headersSent) json(res, 500, { error: 'サーバーのエラー' });
      else res.end();
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = join(HERE, '..', 'docs', 'data-review');
  createReviewServer(dir).listen(PORT, '127.0.0.1', () => {
    console.log(`選択ページ：http://localhost:${PORT}  （止めるときは Ctrl+C）`);
  });
}
