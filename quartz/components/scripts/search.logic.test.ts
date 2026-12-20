import test, { describe } from "node:test"
import assert from "node:assert"
import { FullSlug } from "../../util/path"
import { createTextFragment, preferExactMatches } from "./search.logic"

describe("search result ranking", () => {
  const slugs = ["reading/note", "journal/2026", "journal/2025"] as FullSlug[]
  const data = {
    "reading/note": {
      title: "note",
      content: "困境、野兽、犹如、战斗分别出现在一篇很长的笔记里。",
    },
    "journal/2026": { title: "2026", content: "困兽犹斗，何况是人！" },
    "journal/2025": { title: "2025", content: "困境中的野兽仍在战斗。" },
  }

  test("keeps only literal phrase matches when FlexSearch returns CJK character matches", () => {
    assert.deepStrictEqual(preferExactMatches([0, 1, 2], "困兽犹斗", slugs, data), [1])
  })

  test("finds a literal phrase even when it falls outside FlexSearch's result limit", () => {
    assert.deepStrictEqual(preferExactMatches([0, 2], "困兽犹斗", slugs, data), [1])
  })

  test("falls back to FlexSearch results when there is no literal phrase match", () => {
    assert.deepStrictEqual(preferExactMatches([0, 2], "困兽突围", slugs, data), [0, 2])
  })

  test("matches Latin text without case sensitivity", () => {
    const latinData = { "reading/note": { title: "Quartz Garden", content: "" } }
    assert.deepStrictEqual(preferExactMatches([0], "quartz", slugs, latinData), [0])
  })
})

describe("search result navigation", () => {
  test("creates an encoded browser text fragment", () => {
    assert.strictEqual(
      createTextFragment("困兽犹斗"),
      ":~:text=%E5%9B%B0%E5%85%BD%E7%8A%B9%E6%96%97",
    )

    const url = new URL("https://example.com/journal/2026")
    url.hash = createTextFragment("困兽犹斗")!
    assert.strictEqual(
      url.toString(),
      "https://example.com/journal/2026#:~:text=%E5%9B%B0%E5%85%BD%E7%8A%B9%E6%96%97",
    )
  })

  test("escapes structural hyphens and ignores empty terms", () => {
    assert.strictEqual(createTextFragment("foo-bar"), ":~:text=foo%2Dbar")
    assert.strictEqual(createTextFragment("   "), undefined)
  })
})
