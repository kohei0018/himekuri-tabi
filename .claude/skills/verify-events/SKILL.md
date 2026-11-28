---
name: verify-events
description: Use when himekuri-tabi event YAML drafts (from draft-events or refresh-dates) need checking against their sources before a data PR — run in a fresh subagent that did not write the drafts
---

# verify-events

Check each draft in `data/events/` **only against the pages it cites** (plus the organizer's official page). You did not write these drafts; do not trust their reasoning, only their URLs. The result is pasted into the PR body so the owner can merge by picking choices — the owner never opens sources.

## For each file, check

| Field | Pass when |
| --- | --- |
| dates / rules | `confirmed`: the `source_url` page states this year's dates exactly. `estimated`: the cited pages show the rule (e.g. "毎年5月15日") or past years consistent with it |
| place, lat/lng | the cited/official page names the place; coordinates are within ~1km of it |
| attendance | the `attendance.source_url` page states the number and the `basis` matches who said it |
| kind / scope | fits spec §5.1 (1万人以上, not permanent, not a performer/match event) |
| schema | `npx vitest run tests/data.test.ts` passes; full dates are quoted strings |

A page that does not load, is paywalled at the relevant part, or does not state the value = **not verified**.

## Output (paste-ready for the PR body)

```
## 照合済み（見なくてよい）
- kyoto-aoi-matsuri: 日程・場所・動員数
- naha-hari: 日程・場所

## 選んでください
- [ ] naha-hari / 動員数：出典の琉球新報は 50,500人（2026年、縮小開催）。草案と一致
      A. 50,500人を使う（おすすめ）  B. このイベントを外す
- [ ] naha-hari / 会場：2027年から那覇ふ頭へ移る方針（琉球新報 2026-04-29、「検討」とも）。座標は新会場の推定
      A. 新会場の座標で載せ、note に「会場は変更予定」と書く（おすすめ）  B. 2027年の会場発表まで載せない
```

Also write `docs/data-review/<region>-<period>.md` (e.g. `kyoto-2027-spring.md`): one section per item under 選んでください, same numbering, with the choices and every URL the owner may want to open — the source page for each value in question, the official page, and for any location question a map link `https://www.google.com/maps?q=<lat>,<lng>` built from the file's coordinates. Only URLs that were actually opened. The PR body links to this file. Example section:

```
## 2. naha-hari / 会場

A. 那覇ふ頭の座標で載せる　B. 2027年の会場発表まで載せない

- 会場変更の記事（琉球新報 2026-04-29）：https://ryukyushimpo.jp/national/entry-5218852.html
- 今の場所：https://www.google.com/maps?q=26.2130,127.6710
```

The owner answers these on the local review page (`npm run review`), which parses this file, so keep its shape exactly: `# 確認用URLリスト：<地域> <期間>（PR #N）`, then per item `## <番号>. <タイトル>`, one line of choices `A. …　B. …` (letters A–E, separated by a full-width space), and `- 説明：URL` bullets. The answers land in `docs/data-review/<region>-<period>.answers.json` as `{ items: { "<番号>": { choice, comment } }, overall }`.

**Addable candidates**: after the 選んでください items, continue the same numbering with one item per `judgment` row of the drafter's Dropped table (not `rule` rows). Do not research these further; copy the drafter's reason, URL and `if added` values:

```
## 14. 追加候補：大阪城 西の丸庭園 観桜ナイター

A. 入れない（動員数の出典なし）　B. 入れる（3月下旬〜4月上旬・動員数は推計 2万人でサイトには出さない）

- 公式ページ：https://www.osakacastlepark.jp/
```

Keep A to the short reason and B to the values that would go in the file (dates with 推定/確定, and for an event the attendance and whether it is shown). Exhibitions and bloom have no attendance, so B is dates only.

In the PR body, the 入れなかったもの section is:

```
## 入れなかったもの
- 追加できる（選択ページ 14〜16）：大阪城 西の丸庭園 観桜ナイター／中之島まつり／HOKUSAI展
- 高槻ジャズストリート：ライブ
```

When applying the answers, record each decision by type in `docs/data-review/decisions.md` (attendance source, whether to show, include or not, location, dates, official URL). If an occurrence date is not to be stated yet, keep estimated `dates` for search and add `date_text` for what the site shows. A `B. 入れる` on an addable candidate is handled with the `add-events` skill.

Rules for the output:
- Every item under 選んでください has 2–3 lettered choices, the first is your recommendation, and each choice is something that can be applied without further research.
- If you corrected a value yourself (the source clearly says otherwise), list it under 照合済み as `修正: <field> <old> → <new>（出典）` and edit the file.
- Nothing else: no review instructions, no "please check", no reminders.
