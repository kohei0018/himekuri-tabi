---
name: add-events
description: Use when the himekuri-tabi owner asks to add a specific event or exhibition by name (「〇〇も入れて」), or picks 「B. 入れる」 for an 追加候補 item on the review page
---

# add-events

The owner has decided to include an event. Your job is to get it into `data/events/` with the same checks as any other data, without asking the owner to research anything. The decision to include is made: do not argue it back to them; turn remaining unknowns into choices.

## Steps

1. **Branch.** If the add comes from an open data PR's answers, work on that PR's branch. Otherwise `git switch -c data/add-<id>` from main.
2. **Draft** with an `event-researcher` subagent running `draft-events` for just the named events. Pass along whatever is already known (the 追加候補 item's reason, URL and `if added` values, or the owner's words).
3. **Fill the gaps the owner's decision leaves.** When no source states attendance, use `basis: 推計` with your estimate and `hidden: true` (the number then only drives size and crowd checks, never shown). When only part of the run is inside the period, keep the real dates.
4. **Verify** with a different `event-researcher` running `verify-events`. Any new choices go in the review list as more numbered items (the owner answers them on `npm run review`).
5. **Record** in `docs/data-review/decisions.md`: one row per event, `オーナーが追加`, with the reason it had been left out.
6. `npm test`, `npm run build`, `npm run test:build`, then push (add to the open PR, or open `data/add-<id>`).

## Quick reference

| Situation | Do |
| --- | --- |
| No attendance source | `basis: 推計`, your estimate, `hidden: true` |
| Event < 1万人 by the sources | Still add (owner's call); keep the real number and basis |
| Name is ambiguous (two events match) | One choice item: A/B with each candidate's place and dates |
| Live or sports event | Add a single choice item: A. 入れない（範囲外のジャンル） B. 入れる — the owner may override, but say why it was out |

## Common mistakes

| Mistake | Instead |
| --- | --- |
| Replying "there is no attendance source, so it can't be added" | Add it with `推計` + `hidden: true` |
| Asking the owner to find the official page | Research it, or make it a choice |
| Opening a new PR while the region's PR is still open | Add to that PR's branch |
