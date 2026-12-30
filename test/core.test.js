import assert from "node:assert/strict"
import test from "node:test"
import {
  analyzeDirection,
  detectLanguage,
  formatRtlText,
  guardLeadingEnglish,
  hasDirectionalIsolates,
  normalizeOptions,
  stripDirectionalControls,
  systemPrompt,
} from "../dist/core.js"

test("detects Arabic as RTL", () => {
  const text = "\u0645\u0631\u062d\u0628\u0627 opencode"
  const analysis = analyzeDirection(text, normalizeOptions({}))
  assert.equal(analysis.direction, "rtl")
  assert.equal(analysis.language, "ar")
})

test("treats mixed Persian and English as RTL at twenty percent threshold", () => {
  const text = "\u0627\u06cc\u0646 \u0645\u062a\u0646 \u0641\u0627\u0631\u0633\u06cc \u0628\u0627 opencode config path"
  const analysis = analyzeDirection(text, normalizeOptions({ minRtlRatio: 0.2 }))
  assert.equal(analysis.direction, "rtl")
  assert.ok(analysis.rtlRatio >= 0.2)
})

test("detects Hebrew before generic RTL", () => {
  assert.equal(detectLanguage("\u05e9\u05dc\u05d5\u05dd"), "he")
})

test("preserves neutral text", () => {
  const analysis = analyzeDirection("12345", normalizeOptions({}))
  assert.equal(analysis.direction, "neutral")
})

test("isolates RTL prose without changing code fences", () => {
  const options = normalizeOptions({ isolateAssistantText: "auto" })
  const input = ["\u0633\u0644\u0627\u0645", "```", "const x = 1", "```"].join("\n")
  const output = formatRtlText(input, "auto", options)
  assert.match(output, /^\u200f\u2067/)
  assert.match(output, /```\nconst x = 1\n```$/)
})

test("hard-wraps and right-aligns RTL paragraphs", () => {
  const options = normalizeOptions({ alignRtlParagraphs: true, rtlWrapColumn: 12, rtlAlignColumn: 16 })
  const input = "\u0627\u06cc\u0646 \u06cc\u06a9 \u067e\u0627\u0631\u0627\u06af\u0631\u0627\u0641 \u0637\u0648\u0644\u0627\u0646\u06cc \u0627\u0633\u062a"
  const output = formatRtlText(input, "auto", options)
  const lines = output.split("\n")

  assert.ok(lines.length > 1)
  assert.ok(lines.every((line) => line.includes("\u00a0") && line.includes("\u2067") && line.endsWith("\u2069")))
})

test("wraps RTL markdown blocks in right-aligned containers when requested", () => {
  const options = normalizeOptions({ wrapRtlMarkdown: "auto" })
  const output = formatRtlText("\u0627\u06cc\u0646 \u0645\u062a\u0646 opencode\n\nThis is English.\n\n```js\nconsole.log('hi')\n```", "auto", options)

  assert.match(output, /<div dir="rtl" align="right">/)
  assert.match(output, /<\/div>/)
  assert.match(output, /\u2067/)
  assert.match(output, /This is English\./)
  assert.match(output, /```js\nconsole\.log\('hi'\)\n```/)
})

test("preserves markdown structures while formatting RTL blocks", () => {
  const options = normalizeOptions({ wrapRtlMarkdown: "auto", minRtlRatio: 0.2 })
  const input = [
    "# \u0639\u0646\u0648\u0627\u0646 \u0641\u0627\u0631\u0633\u06cc",
    "",
    "\u0627\u06cc\u0646 \u06cc\u06a9 \u067e\u0627\u0631\u0627\u06af\u0631\u0627\u0641 \u0641\u0627\u0631\u0633\u06cc \u0628\u0627 `npm install` \u0648 API \u0627\u0633\u062a.",
    "",
    "This is an English paragraph with `inline code`.",
    "",
    "> \u0627\u06cc\u0646 \u06cc\u06a9 \u0646\u0642\u0644 \u0642\u0648\u0644 \u0641\u0627\u0631\u0633\u06cc \u0627\u0633\u062a.",
    "",
    "- \u0622\u06cc\u062a\u0645 \u0627\u0648\u0644 \u0641\u0627\u0631\u0633\u06cc",
    "- item second English",
    "",
    "1. \u0645\u0631\u062d\u0644\u0647 \u0627\u0648\u0644",
    "2. step second English",
    "",
    "```js",
    "console.log('\u0633\u0644\u0627\u0645')",
    "```",
  ].join("\n")
  const output = formatRtlText(input, "auto", options)

  assert.match(output, /^# \u200f\u2067\u0639\u0646\u0648\u0627\u0646 \u0641\u0627\u0631\u0633\u06cc\u2069/m)
  assert.match(output, /<div dir="rtl" align="right">\s*\u200f\u2067\u0627\u06cc\u0646 \u06cc\u06a9/)
  assert.match(output, /This is an English paragraph with `inline code`\./)
  assert.match(output, /^> \u200f\u2067\u0627\u06cc\u0646 \u06cc\u06a9 \u0646\u0642\u0644 \u0642\u0648\u0644 \u0641\u0627\u0631\u0633\u06cc \u0627\u0633\u062a\.\u2069/m)
  assert.match(output, /^- \u200f\u2067\u0622\u06cc\u062a\u0645 \u0627\u0648\u0644 \u0641\u0627\u0631\u0633\u06cc\u2069/m)
  assert.match(output, /^- item second English$/m)
  assert.match(output, /^\u200f\u2067\u06f1\. \u0645\u0631\u062d\u0644\u0647 \u0627\u0648\u0644\u2069/m)
  assert.match(output, /^2\. step second English$/m)
  assert.match(output, /```js\nconsole\.log\('\u0633\u0644\u0627\u0645'\)\n```/)
})

test("keeps tables and code fences structurally left-to-right", () => {
  const options = normalizeOptions({ wrapRtlMarkdown: "auto", minRtlRatio: 0.2 })
  const input = [
    "\u067e\u0627\u0631\u0627\u06af\u0631\u0627\u0641 \u0641\u0627\u0631\u0633\u06cc \u0642\u0628\u0644 \u0627\u0632 \u06a9\u062f.",
    "",
    "```bash",
    "npm install",
    "npm run dev",
    "```",
    "",
    "| \u0639\u0646\u0648\u0627\u0646 | Value |",
    "| --- | --- |",
    "| RTL | \u0645\u062a\u0646 \u0641\u0627\u0631\u0633\u06cc |",
    "| English | English content |",
  ].join("\n")
  const output = formatRtlText(input, "auto", options)

  assert.match(output, /<div dir="rtl" align="right">\s*\u200f\u2067\u067e\u0627\u0631\u0627\u06af\u0631\u0627\u0641/)
  assert.match(output, /```bash\nnpm install\nnpm run dev\n```/)
  assert.match(output, /^\| \u2066\u0639\u0646\u0648\u0627\u0646\u2069 \| \u2066Value\u2069 \|$/m)
  assert.match(output, /^\| --- \| --- \|$/m)
  assert.match(output, /^\| \u2066RTL\u2069 \| \u2066\u0645\u062a\u0646 \u0641\u0627\u0631\u0633\u06cc\u2069 \|$/m)
  assert.match(output, /^\| \u2066English\u2069 \| \u2066English content\u2069 \|$/m)
})

test("isolates inline code spans within RTL lines", () => {
  const options = normalizeOptions({ isolateAssistantText: "auto" })
  const input = "تابع `fetchUserData()` در فایل `/src/api/user.ts` تعریف شده است."
  const output = formatRtlText(input, "auto", options)
  assert.ok(output.startsWith("\u200f\u2067"))
  assert.match(output, /`\u2066fetchUserData\(\)\u2069`/)
  assert.match(output, /`\u2066\/src\/api\/user\.ts\u2069`/)
})

test("groups consecutive paragraph lines into a single bidi isolation block", () => {
  const options = normalizeOptions({ isolateAssistantText: "auto" })
  const input = [
    "این خط اول یک پاراگراف است.",
    "این خط دوم همان پاراگراف است."
  ].join("\n")
  const output = formatRtlText(input, "auto", options)
  const lines = output.split("\n")
  assert.ok(lines[0].startsWith("\u200f\u2067"))
  assert.ok(!lines[0].endsWith("\u2069"))
  assert.ok(!lines[1].startsWith("\u2067"))
  assert.ok(lines[1].endsWith("\u2069"))
})

test("comprehensively isolates markdown formatting markers (bold, italic, strikethrough)", () => {
  const options = normalizeOptions({ isolateAssistantText: "auto" })
  assert.equal(formatRtlText("**سلام**", "auto", options), "**\u200f\u2067سلام\u2069**")
  assert.equal(formatRtlText("*سلام*", "auto", options), "*\u200f\u2067سلام\u2069*")
  assert.equal(formatRtlText("_سلام_", "auto", options), "_\u200f\u2067سلام\u2069_")
  assert.equal(formatRtlText("~~سلام~~", "auto", options), "~~\u200f\u2067سلام\u2069~~")
  assert.equal(formatRtlText("***سلام***", "auto", options), "***\u200f\u2067سلام\u2069***")
})

test("converts digits only when requested", () => {
  const options = normalizeOptions({ digitMode: "eastern-arabic" })
  const output = formatRtlText("\u0634\u0645\u0627\u0631\u0647 123", "auto", options)
  assert.match(output, /\u06f1\u06f2\u06f3/)
})

test("strips bidi controls", () => {
  assert.equal(stripDirectionalControls("\u2067abc\u2069"), "abc")
})

test("creates system guidance", () => {
  const prompt = systemPrompt(normalizeOptions({ language: "fa" }))
  assert.ok(prompt?.includes("Persian"))
  assert.ok(prompt?.includes("code blocks"))
})

test("guards a leading English word without disturbing Markdown markers", () => {
  assert.equal(guardLeadingEnglish("Hello world", "پاسخ:"), "پاسخ: Hello world")
  assert.equal(guardLeadingEnglish("  Chisle 3.14.2", "پاسخ:"), "  پاسخ: Chisle 3.14.2")
  assert.equal(guardLeadingEnglish("## HTTP 200", "پاسخ:"), "## پاسخ: HTTP 200")
  assert.equal(guardLeadingEnglish("- item one", "پاسخ:"), "- پاسخ: item one")
  assert.equal(guardLeadingEnglish("**OpenCode**", "پاسخ:"), "**پاسخ: OpenCode**")
  assert.equal(guardLeadingEnglish("سلام opencode", "پاسخ:"), "سلام \u200F\u2066opencode\u2069")
  assert.equal(guardLeadingEnglish("```js\nconst x = 1\n```", "پاسخ:"), "```js\nconst x = 1\n```")
  assert.equal(guardLeadingEnglish("Hello world", normalizeOptions({ avoidLeadingEnglish: true }).leadingPersianPrefix), "ج_ Hello world")
  assert.equal(guardLeadingEnglish("Hello world", "\u200F"), "\u200FHello world")
  assert.equal(guardLeadingEnglish("Hello world", "\u0640"), "\u0640 Hello world")
  assert.equal(guardLeadingEnglish("Hello world", "؛"), "؛ Hello world")
})

test("anchors every non-code line when anchorAllLines is enabled", () => {
  const source = [
    "§12§ سلام دنیا",
    "",
    "Hello world",
    "- خط تیره‌دار",
    "## عنوان",
    "1. `views/items/default_smart.php`: متن فارسی",
    "```js",
    "const x = 1",
    "```",
    "    indented code",
  ].join("\n")
  const output = guardLeadingEnglish(source, "ج_", true)
  const lines = output.split("\n")
  assert.equal(lines[0], "§12§ ج_ سلام دنیا")
  assert.equal(lines[1], "")
  assert.equal(lines[2], "ج_ Hello world")
  assert.equal(lines[3], "ج_ - خط تیره‌دار")
  assert.equal(lines[4], "ج_ ## عنوان")
  assert.equal(lines[5], "ج_ ۱. `views/items/default_smart.php`: متن فارسی")
  assert.equal(lines[6], "```js")
  assert.equal(lines[7], "const x = 1")
  assert.equal(lines[8], "```")
  assert.equal(lines[9], "    indented code")
  assert.equal(guardLeadingEnglish(output, "ج_", true), output)
})

test("wraps long anchored lines so every visual line starts with the prefix", () => {
  const long = "این یک خط بلند فارسی است که باید در چند سطر شکسته شود تا هر سطر با پیشوند شروع شود و هیچ سطری بدون پیشوند نماند و متن از سمت راست درست دیده شود."
  const output = guardLeadingEnglish(long, "ج_", true, 40)
  const lines = output.split("\n")
  assert.ok(lines.length > 1)
  for (const line of lines) assert.ok(line.startsWith("ج_ "), line)
  assert.equal(guardLeadingEnglish(output, "ج_", true, 40), output)
})

test("re-wraps and canonicalizes lines that already carry a model-written prefix", () => {
  const long = "ج_ این خط از قبل با پیشوند آمده و طولانی است و باید باز هم به چند بخش کوتاه‌تر شکسته شود تا همهٔ خطوط نمایشی با یک پیشوند یکدست شروع شوند."
  const output = guardLeadingEnglish(long, "ج_", true, 40)
  const lines = output.split("\n")
  assert.ok(lines.length > 1)
  for (const line of lines) assert.ok(line.startsWith("ج_ "), line)
  assert.ok(!output.includes("ج_ ج_"))
  assert.equal(guardLeadingEnglish(output, "ج_", true, 40), output)
})

test("does not split inline code while wrapping anchored lines", () => {
  const source = "متن `htmlspecialchars(..., ENT_QUOTES, 'UTF-8')` و ادامهٔ توضیح طولانی برای آزمایش شکستن خط در چند بخش دیگر."
  const output = guardLeadingEnglish(source, "ج_", true, 35)
  assert.ok(output.includes("`htmlspecialchars(..., ENT_QUOTES, 'UTF-8')`"))
  for (const line of output.split("\n")) assert.ok(line.startsWith("ج_ "))
})

test("converts ordered-list numbers to Persian digits in RTL lines", () => {
  const options = normalizeOptions({ isolateAssistantText: "auto" })
  const output = formatRtlText("1. مورد اول\n2. مورد دوم", "auto", options)
  assert.match(output, /^\u200f\u2067\u06f1\. \u0645\u0648\u0631\u062f \u0627\u0648\u0644\u2069$/m)
  assert.match(output, /\n\u200f\u2067\u06f2\. \u0645\u0648\u0631\u062f \u062f\u0648\u0645\u2069$/)
})

test("isolates English words inside RTL prose with an RTL mark instead of a visible prefix", () => {
  assert.equal(
    guardLeadingEnglish("متن isolate ادامه دارد", "ج_"),
    "متن \u200F\u2066isolate\u2069 ادامه دارد",
  )
  assert.equal(
    guardLeadingEnglish("متن `isolate` و https://example.com/isolate ادامه دارد", "ج_"),
    "متن `isolate` و https://example.com/isolate ادامه دارد",
  )
  assert.equal(
    guardLeadingEnglish("متن \u200F\u2066isolate\u2069 ادامه دارد", "ج_"),
    "متن \u200F\u2066isolate\u2069 ادامه دارد",
  )
})

test("handles ordered RTL items that already use Persian digits", () => {
  assert.equal(
    guardLeadingEnglish("۱. `views/items/default_smart.php`: متن فارسی", "ج_"),
    "ج_ ۱. `views/items/default_smart.php`: متن فارسی",
  )
  const options = normalizeOptions({ isolateAssistantText: "auto", avoidLeadingEnglish: true })
  const guarded = guardLeadingEnglish("۱. `views/items/default_smart.php`: متن فارسی", options.leadingPersianPrefix)
  const output = formatRtlText(guarded, "auto", options)
  assert.match(output, /^\u200f\u2067\u062c_ \u06f1\. `/u)
})

test("anchors ordered RTL items whose content starts with inline code", () => {
  assert.equal(
    guardLeadingEnglish("1. `views/items/default_smart.php`: متن فارسی", "ج_"),
    "ج_ ۱. `views/items/default_smart.php`: متن فارسی",
  )
  assert.equal(
    guardLeadingEnglish("1. جایگزینی فارسی", "ج_"),
    "1. جایگزینی فارسی",
  )
})

test("keeps number markers Persian when an ordered RTL item is mostly code", () => {
  const options = normalizeOptions({ isolateAssistantText: "auto" })
  const input = "1. `views/items/default_smart.php`: جایگزینی `JFactory` با `Factory` و `getMenu()->getActive()` و `Joomla\\CMS\\Router\\Route`."
  const output = formatRtlText(input, "auto", options)
  assert.match(output, /^\u200f\u2067\u06f1\. /u)
  assert.ok(output.includes("جایگزینی"))
})

test("keeps the reply tag ahead of the leading anchor", () => {
  assert.equal(guardLeadingEnglish("§904§ Hello world", "ج_"), "§904§ ج_ Hello world")
  assert.equal(
    guardLeadingEnglish("§904§ \u2067Test این خط", "ج_"),
    "§904§ \u200F\u2067ج_ Test این خط",
  )
})

test("adds an RLM before a line-level isolate that lacks one", () => {
  assert.equal(
    guardLeadingEnglish("\u2067\u200FHello world\u2069", "\u200F"),
    "\u200F\u2067\u200FHello world\u2069",
  )
  assert.equal(
    guardLeadingEnglish("\u200F\u2067Hello world\u2069", "\u200F"),
    "\u200F\u2067Hello world\u2069",
  )
})

test("adds the opening rule to system guidance only when enabled", () => {
  const off = systemPrompt(normalizeOptions({ language: "fa" }))
  const on = systemPrompt(normalizeOptions({ language: "fa", avoidLeadingEnglish: true }))
  assert.ok(off)
  assert.ok(on?.includes("never start a line with an English word"))
  assert.ok(!off.includes("never start a line with an English word"))
  const anchored = systemPrompt(normalizeOptions({ language: "fa", avoidLeadingEnglish: true, anchorAllLines: true }))
  assert.ok(!anchored?.includes("never start a line with an English word"))
})

test("guards every prose line but leaves code blocks untouched", () => {
  const input = [
    "Hello world",
    "",
    "## HTTP 200",
    "- item one",
    "1. First step",
    "سلام opencode",
    "```js",
    "const x = 1",
    "// keep this line",
    "```",
    "",
    "    indented code",
  ].join("\n")
  const output = guardLeadingEnglish(input, "پاسخ:")
  assert.equal(
    output,
    [
      "پاسخ: Hello world",
      "",
      "## پاسخ: HTTP 200",
      "- پاسخ: item one",
      "1. پاسخ: First step",
      "سلام \u200F\u2066opencode\u2069",
      "```js",
      "const x = 1",
      "// keep this line",
      "```",
      "",
      "    indented code",
    ].join("\n"),
  )
})

test("uses column-level direction when majority of cells in a column are RTL", () => {
  const options = normalizeOptions({ isolateAssistantText: "auto" })
  const input = [
    "| \u0648\u0636\u0639\u06cc\u062a | \u06a9\u0627\u0631 |",
    "| --- | --- |",
    "| \u062a\u0645\u0627\u0645 | \u06a9\u0627\u0645\u0646\u062a \u0631\u0648\u06cc issue\u0647\u0627 |",
    "| \u062a\u0645\u0627\u0645 | \u0633\u0627\u062e\u062a\u0646 feature request |",
    "| \u062a\u0645\u0627\u0645 | \u0627\u0635\u0644\u0627\u062d compliance |",
  ].join("\n")
  const output = formatRtlText(input, "auto", options)

  assert.match(output, /^\| \u200f\u2067\u0648\u0636\u0639\u06cc\u062a\u2069 \| \u200f\u2067\u06a9\u0627\u0631\u2069 \|$/m)
  assert.match(output, /^\| --- \| --- \|$/m)
  assert.match(output, /^\| \u200f\u2067\u062a\u0645\u0627\u0645\u2069 \| \u200f\u2067\u06a9\u0627\u0645\u0646\u062a \u0631\u0648\u06cc issue\u0647\u0627\u2069 \|$/m)
  assert.match(output, /^\| \u200f\u2067\u062a\u0645\u0627\u0645\u2069 \| \u200f\u2067\u0633\u0627\u062e\u062a\u0646 feature request\u2069 \|$/m)
  assert.match(output, /^\| \u200f\u2067\u062a\u0645\u0627\u0645\u2069 \| \u200f\u2067\u0627\u0635\u0644\u0627\u062d compliance\u2069 \|$/m)
})

test("column direction defaults to LTR when no RTL majority", () => {
  const options = normalizeOptions({ isolateAssistantText: "auto" })
  const input = [
    "| Name | Value |",
    "| --- | --- |",
    "| alpha | beta |",
    "| gamma | \u0645\u062a\u0646 |",
  ].join("\n")
  const output = formatRtlText(input, "auto", options)

  assert.match(output, /^\| \u2066Name\u2069 \| \u2066Value\u2069 \|$/m)
  assert.match(output, /^\| \u2066alpha\u2069 \| \u2066beta\u2069 \|$/m)
  assert.match(output, /^\| \u2066gamma\u2069 \| \u2066\u0645\u062a\u0646\u2069 \|$/m)
})

test("detects existing bidi isolates so text is not wrapped twice", () => {
  const options = normalizeOptions({})
  const once = formatRtlText("سلام opencode", "auto", options)

  assert.equal(hasDirectionalIsolates("سلام opencode"), false)
  assert.equal(hasDirectionalIsolates(once), true)
  assert.notEqual(formatRtlText(once, "auto", options), once)
})
