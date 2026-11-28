# 管理者用の選択ページ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm run review` で、データPRの確認用URLリストを A/B/C で答えられるローカルページを開き、答えを `.answers.json` に保存する。

**Architecture:** 純粋関数（Markdown の読み取り・答えの検証）を `scripts/review/lib.mjs` に置いて Vitest で試す。`scripts/review-server.mjs` は `node:http` で API と1枚の HTML（`scripts/review/page.html`、素の JS）を返すだけ。

**Tech Stack:** Node 標準（`node:http`, `node:fs/promises`, `node:path`）、Vitest。依存は増やさない。

**Spec:** `docs/superpowers/specs/2026-11-28-review-page-design.md`

## Global Constraints

- 待ち受けは `127.0.0.1:4400` だけ
- 読むのは `docs/data-review/*.md`（`decisions.md` を除く）、書くのは `docs/data-review/<name>.answers.json` だけ
- 追加の npm 依存なし
- 画面の文言は日本語。A がおすすめ（印を付ける）
- 答えの形：`{ "items": { "<番号>": { "choice": "A", "comment": "" } }, "overall": "", "saved_at": "<ISO>" }`

## Review Focus

- `name` に `../` などを入れた要求 → 400 で拒否（`docs/data-review/` の外を読まない・書かない）
- ほかのサイトのページからの POST（CSRF）→ `Origin` が `http://127.0.0.1:4400` / `http://localhost:4400` 以外なら 403
- 選択肢が `　`（全角スペース）区切りで1行に並ぶ → 別々の選択肢になる。項目にない文字（例：B しかないのに C）を保存 → 400
- 選択肢の行がない節（前書きなど）→ 項目にしない
- `.answers.json` が壊れている → 空の答えとして開ける（落ちない）

---

### Task 1: Markdown の読み取りと答えの検証

**Files:**
- Create: `scripts/review/lib.mjs`
- Test: `tests/review.test.ts`

**Interfaces:**
- Produces:
  - `parseReviewMd(md: string): { title: string; items: { no: string; title: string; choices: { letter: string; text: string }[]; links: { label: string; url: string }[]; notes: string[] }[] }` — `# ` の行が title（`確認用URLリスト：` を取る）。`## <番号>. <タイトル>` が1項目。`A. …` で始まる行を選択肢に分割（`/(?:^|[\s　]+)([A-E])\.\s*/u`）。`- 説明：URL`（全角・半角コロン）が links、それ以外の `- ` 行は notes。選択肢のない節は捨てる
  - `isValidName(name: string): boolean` — `/^[a-z0-9]+(-[a-z0-9]+)*$/`
  - `validateAnswers(body: unknown, items): { ok: true; value } | { ok: false; error: string }` — items のキーは存在する番号だけ、choice はその項目の文字か `''`、comment と overall は文字列（省略時 `''`）。value に `saved_at`（ISO）を付ける

- [ ] **Step 1: テストを書く**（`tests/review.test.ts`）
  - `parses items, choices split by full-width space, links and notes`：`kyoto-2027-spring.md` と同じ形の文字列で、項目1が `{ no: '1', title: '葵祭 / 公式サイトのURL', choices: [{letter:'A', text:'京都市観光協会の葵祭ページのまま'},{letter:'B', …}] }`、links が3件・url が `https://ja.kyoto.travel/event/major/aoi/` から
  - `skips sections without choices`：前書きの `---` や選択肢なしの `## メモ` は items に入らない
  - `parses the real Kyoto list`：`docs/data-review/kyoto-2027-spring.md` を読んで items が13件、全部に choices が2つ以上
  - `rejects bad names`：`'../x'`, `'Kyoto'`, `'a/b'`, `''` は false、`'osaka-2027-spring'` は true
  - `validates answers`：存在しない番号 → error、項目にない文字 → error、正しいもの → ok で `saved_at` がある

- [ ] **Step 2:** `npx vitest run tests/review.test.ts` → FAIL（モジュールがない）
- [ ] **Step 3:** `scripts/review/lib.mjs` を実装（型は JSDoc）
- [ ] **Step 4:** `npx vitest run tests/review.test.ts` → PASS、`npm test` 全体も PASS
- [ ] **Step 5:** commit `feat: parse review lists and validate answers`

### Task 2: サーバーと画面

**Files:**
- Create: `scripts/review-server.mjs`, `scripts/review/page.html`
- Modify: `package.json`（`"review": "node scripts/review-server.mjs"`）
- Test: `tests/review-server.test.ts`

**Interfaces:**
- Consumes: Task 1 の3関数
- Produces: `createReviewServer(dir: string): http.Server`（`listen` は呼び出し側。ファイルを直接実行したときだけ `127.0.0.1:4400` で listen してURLを表示）
  - `GET /` → page.html
  - `GET /api/lists` → `[{ name, title, count, answered }]`（answered = 選ばれた項目の数）
  - `GET /api/lists/:name` → `{ name, title, items, answers }`（answers がない・壊れている → `{ items:{}, overall:'' }`）
  - `POST /api/lists/:name/answers` → 検証して保存（JSON を2スペースで整形、末尾改行）、`{ ok: true, saved_at }`
  - 不正な name → 400、ない name → 404、Origin が違う POST → 403

- [ ] **Step 1: テストを書く**（一時ディレクトリに md を置き、`listen(0)` で起動して `fetch`）
  - `lists files except decisions.md`
  - `round-trips answers`：POST 後に GET すると答えが入っている、ファイルが `<name>.answers.json` にある
  - `rejects traversal and foreign origin`：`/api/lists/..%2Fx` → 400、`Origin: https://evil.example` の POST → 403
  - `broken answers file opens empty`
- [ ] **Step 2:** FAIL を確認
- [ ] **Step 3:** サーバーを実装。page.html：一覧 → 回答画面（`#<name>`）。項目カード（選択肢ボタン、A に「おすすめ」、リンクは `target="_blank" rel="noopener"`、notes、コメント欄）、上部に未回答数と「全部おすすめ（A）にする」（未回答の項目だけ A にする）、下部に全体コメントと「保存」。保存後「保存しました（時刻）」。文字列は textContent で入れる（innerHTML に生の値を入れない）。幅 390px でも横スクロールなし
- [ ] **Step 4:** テスト PASS、`npm test` / `npm run check` PASS。`npm run review` を起動し、京都のリストで選択→保存→再読み込みで残ることをブラウザで確認（headless Edge の CDP、390px も）。試した `.answers.json` は消す
- [ ] **Step 5:** commit `feat: local review page (npm run review)`

### Task 3: 手順書の更新

**Files:**
- Modify: `.claude/skills/verify-events/SKILL.md`（URLリストの形式は `## 番号. タイトル` / `A. …　B. …` / `- 説明：URL` を守る。ページが読むため）、`RESUME.md`（データのPRの手順に「オーナーは `npm run review` で答える → `.answers.json` を読んで反映し、`decisions.md` に記録」、今の状態・次にやることを更新）

- [ ] **Step 1:** 2ファイルを書き換える
- [ ] **Step 2:** commit `docs: use the review page in the data PR steps`、push、PR を作る
