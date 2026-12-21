import assert from "node:assert/strict"
import test from "node:test"
import { forceRtl, RTL_REMINDER } from "../dist/core.js"

const RLM = "\u200F"

test("legacy forceRtl still prefixes non-code lines with RLM", () => {
  const input = ["سلام", "```sh", "ls -la", "```", "دنیا"].join("\n")
  assert.equal(forceRtl(input), [RLM + "سلام", "```sh", "ls -la", "```", RLM + "دنیا"].join("\n"))
})

test("legacy forceRtl does not add a second mark", () => {
  assert.equal(forceRtl(RLM + "سلام"), RLM + "سلام")
})

test("legacy reminder tells the model not to emit bidi controls itself", () => {
  assert.match(RTL_REMINDER, /bidi control characters manually/)
})
