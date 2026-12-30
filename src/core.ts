/*
 * opencode-rtl-fa — Persian-first RTL support for OpenCode 2.
 * Copyright (C) 2026 Morteza Honar. GPL-2.0-or-later.
 *
 * Portions of the RTL detection, bidi isolation and stream rewriting logic are
 * derived from opencode-rtl by razavioo (MIT). See THIRD_PARTY_NOTICES.md.
 */

export const PLUGIN_ID = "opencode-rtl-fa"

export const RTL_LANGUAGES = ["ar", "fa", "he", "ur", "ps", "sd", "yi", "dv", "ug", "ku"] as const

export type RtlLanguage = (typeof RTL_LANGUAGES)[number]
export type LanguageOption = "auto" | "none" | RtlLanguage
export type Direction = "rtl" | "ltr" | "neutral"
export type IsolationMode = "off" | "auto" | "always"
export type IsolationOption = boolean | IsolationMode
export type DigitMode = "preserve" | "latin" | "arabic-indic" | "eastern-arabic"
export type ForceDirection = "auto" | "rtl" | "ltr"
export type RtlWrapper = "off" | "auto" | "always"

export type RtlPluginOptions = {
  enabled?: boolean
  language?: LanguageOption
  systemGuidance?: boolean | string
  isolateUserMessages?: IsolationOption
  isolateAssistantText?: IsolationOption
  isolateToolOutput?: IsolationOption
  minRtlRatio?: number
  minRtlCharacters?: number
  digitMode?: DigitMode
  forceDirection?: ForceDirection
  alignRtlParagraphs?: boolean
  rtlWrapColumn?: number
  rtlAlignColumn?: number
  wrapRtlMarkdown?: RtlWrapper
  avoidLeadingEnglish?: boolean
  anchorAllLines?: boolean
  leadingPersianPrefix?: string
  directionEnv?: boolean
  includeLanguageHint?: boolean
  notifyOnStart?: boolean
  debug?: boolean
}

export type NormalizedRtlOptions = {
  enabled: boolean
  language: LanguageOption
  systemGuidance: boolean | string
  isolateUserMessages: IsolationMode
  isolateAssistantText: IsolationMode
  isolateToolOutput: IsolationMode
  minRtlRatio: number
  minRtlCharacters: number
  digitMode: DigitMode
  forceDirection: ForceDirection
  alignRtlParagraphs: boolean
  rtlWrapColumn: number
  rtlAlignColumn: number
  wrapRtlMarkdown: RtlWrapper
  avoidLeadingEnglish: boolean
  anchorAllLines: boolean
  leadingPersianPrefix: string
  directionEnv: boolean
  includeLanguageHint: boolean
  notifyOnStart: boolean
  debug: boolean
}

export type DirectionAnalysis = {
  direction: Direction
  language: RtlLanguage | "unknown" | "none"
  rtlCharacters: number
  ltrCharacters: number
  rtlRatio: number
}

const RLI = "\u2067"
const LRI = "\u2066"
const PDI = "\u2069"
const RLM = "\u200F"
const ALM = "\u061C"
const NBSP = "\u00a0"

/**
 * @deprecated Kept only for callers of the old 1.x plugin. The V2 plugin uses
 * `formatRtlText` with Unicode isolates instead of prefixing every line with RLM.
 */
export const RTL_REMINDER = [
  "OUTPUT FORMAT (hard rule, applies to every reply you write):",
  "When the user writes Persian, think, reason and write in Persian.",
  "Preserve Markdown, code blocks, commands, paths and identifiers as-is.",
  "Do not add bidi control characters manually; the plugin handles layout.",
].join(" ")

/**
 * @deprecated Compatibility shim for the old 1.x `forceRtl` export. It prefixes
 * non-code, non-blank lines with U+200F. New code should use `formatRtlText`.
 */
export function forceRtl(text: string, mark: string = RLM): string {
  if (!text) return text
  let insideFence = false
  return text
    .split("\n")
    .map((line) => {
      const trimmed = line.trimStart()
      if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
        insideFence = !insideFence
        return line
      }
      if (insideFence || !line.trim() || line.startsWith(mark)) return line
      return mark + line
    })
    .join("\n")
}

const RTL_GLOBAL =
  /[\u0590-\u05ff\u0600-\u06ff\u0700-\u074f\u0750-\u077f\u0780-\u07bf\u07c0-\u07ff\u0800-\u083f\u0840-\u085f\u0860-\u086f\u0870-\u089f\u08a0-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1e95f}]/gu
const LTR_GLOBAL = /[A-Za-z\u00c0-\u02af\u0370-\u052f]/gu
const DIRECTIONAL_CONTROLS = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu
const ISOLATES = /[\u2066-\u2069]/u
const HEBREW = /[\u0590-\u05ff]/u
const URDU = /[\u0679\u0688\u0691\u06ba\u06be\u06c1-\u06c3\u06d2]/u
const PERSIAN = /[\u067e\u0686\u0698\u06af]/u
const ARABIC = /[\u0600-\u06ff\u0750-\u077f\u0870-\u089f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/u
const THAANA = /[\u0780-\u07bf]/u
const YIDDISH = /[\u05f0-\u05f4]/u

const DEFAULT_OPTIONS: NormalizedRtlOptions = {
  enabled: true,
  language: "auto",
  systemGuidance: true,
  isolateUserMessages: "auto",
  isolateAssistantText: "auto",
  isolateToolOutput: "off",
  minRtlRatio: 0.2,
  minRtlCharacters: 2,
  digitMode: "preserve",
  forceDirection: "auto",
  alignRtlParagraphs: false,
  rtlWrapColumn: 96,
  rtlAlignColumn: 96,
  wrapRtlMarkdown: "off",
  avoidLeadingEnglish: false,
  anchorAllLines: false,
  leadingPersianPrefix: "ج_",
  directionEnv: true,
  includeLanguageHint: true,
  notifyOnStart: false,
  debug: false,
}

export function normalizeOptions(input: unknown): NormalizedRtlOptions {
  const raw = isRecord(input) ? input : {}
  return {
    enabled: readBoolean(raw.enabled, DEFAULT_OPTIONS.enabled),
    language: readLanguage(raw.language, DEFAULT_OPTIONS.language),
    systemGuidance: readSystemGuidance(raw.systemGuidance, DEFAULT_OPTIONS.systemGuidance),
    isolateUserMessages: readIsolation(raw.isolateUserMessages, DEFAULT_OPTIONS.isolateUserMessages),
    isolateAssistantText: readIsolation(raw.isolateAssistantText, DEFAULT_OPTIONS.isolateAssistantText),
    isolateToolOutput: readIsolation(raw.isolateToolOutput, DEFAULT_OPTIONS.isolateToolOutput),
    minRtlRatio: readNumber(raw.minRtlRatio, DEFAULT_OPTIONS.minRtlRatio, 0, 1),
    minRtlCharacters: Math.max(0, Math.trunc(readNumber(raw.minRtlCharacters, DEFAULT_OPTIONS.minRtlCharacters, 0, 1000))),
    digitMode: readDigitMode(raw.digitMode, DEFAULT_OPTIONS.digitMode),
    forceDirection: readForceDirection(raw.forceDirection, DEFAULT_OPTIONS.forceDirection),
    alignRtlParagraphs: readBoolean(raw.alignRtlParagraphs, DEFAULT_OPTIONS.alignRtlParagraphs),
    rtlWrapColumn: Math.trunc(readNumber(raw.rtlWrapColumn, DEFAULT_OPTIONS.rtlWrapColumn, 20, 240)),
    rtlAlignColumn: Math.trunc(readNumber(raw.rtlAlignColumn, DEFAULT_OPTIONS.rtlAlignColumn, 20, 240)),
    wrapRtlMarkdown: readRtlWrapper(raw.wrapRtlMarkdown, DEFAULT_OPTIONS.wrapRtlMarkdown),
    avoidLeadingEnglish: readBoolean(raw.avoidLeadingEnglish, DEFAULT_OPTIONS.avoidLeadingEnglish),
    anchorAllLines: readBoolean(raw.anchorAllLines, DEFAULT_OPTIONS.anchorAllLines),
    leadingPersianPrefix: readPrefix(raw.leadingPersianPrefix, DEFAULT_OPTIONS.leadingPersianPrefix),
    directionEnv: readBoolean(raw.directionEnv, DEFAULT_OPTIONS.directionEnv),
    includeLanguageHint: readBoolean(raw.includeLanguageHint, DEFAULT_OPTIONS.includeLanguageHint),
    notifyOnStart: readBoolean(raw.notifyOnStart, DEFAULT_OPTIONS.notifyOnStart),
    debug: readBoolean(raw.debug, DEFAULT_OPTIONS.debug),
  }
}

export function analyzeDirection(text: string, options: Pick<NormalizedRtlOptions, "language" | "minRtlCharacters" | "minRtlRatio"> = DEFAULT_OPTIONS): DirectionAnalysis {
  if (options.language === "none") {
    return { direction: "ltr", language: "none", rtlCharacters: 0, ltrCharacters: 0, rtlRatio: 0 }
  }

  const rtlCharacters = countMatches(text, RTL_GLOBAL)
  const ltrCharacters = countMatches(text, LTR_GLOBAL)
  const directionalCharacters = rtlCharacters + ltrCharacters
  const rtlRatio = directionalCharacters === 0 ? 0 : rtlCharacters / directionalCharacters
  const detectedLanguage = options.language === "auto" ? detectLanguage(text) : options.language

  if (options.language !== "auto" && isRtlLanguage(options.language)) {
    return { direction: "rtl", language: options.language, rtlCharacters, ltrCharacters, rtlRatio }
  }

  if (rtlCharacters >= options.minRtlCharacters && rtlRatio >= options.minRtlRatio) {
    return { direction: "rtl", language: detectedLanguage, rtlCharacters, ltrCharacters, rtlRatio }
  }

  if (directionalCharacters === 0) {
    return { direction: "neutral", language: detectedLanguage, rtlCharacters, ltrCharacters, rtlRatio }
  }

  return { direction: "ltr", language: detectedLanguage, rtlCharacters, ltrCharacters, rtlRatio }
}

export function detectLanguage(text: string): RtlLanguage | "unknown" {
  if (YIDDISH.test(text)) return "yi"
  if (HEBREW.test(text)) return "he"
  if (THAANA.test(text)) return "dv"
  if (URDU.test(text)) return "ur"
  if (PERSIAN.test(text)) return "fa"
  if (ARABIC.test(text)) return "ar"
  return "unknown"
}

export function formatRtlText(text: string, mode: IsolationMode, options: NormalizedRtlOptions): string {
  if (!options.enabled) return text
  if (mode === "off" && options.digitMode === "preserve") return text

  if (options.wrapRtlMarkdown !== "off") {
    return wrapMarkdownRtl(text, mode, options)
  }

  const linesWithNewlines = text.split(/(\r?\n)/)
  const lines: string[] = []
  const newlines: string[] = []

  for (let i = 0; i < linesWithNewlines.length; i += 2) {
    lines.push(linesWithNewlines[i] ?? "")
    newlines.push(linesWithNewlines[i + 1] ?? "")
  }

  const formattedLines = new Array<string>(lines.length)
  let inFence = false

  let i = 0
  while (i < lines.length) {
    const line = lines[i]!
    const trimmed = line.trimStart()
    const isFence = trimmed.startsWith("```") || trimmed.startsWith("~~~")

    if (isFence) {
      inFence = !inFence
      formattedLines[i] = line
      i++
      continue
    }

    if (inFence || isIndentedCode(line)) {
      formattedLines[i] = line
      i++
      continue
    }

    if (!line.trim()) {
      formattedLines[i] = line
      i++
      continue
    }

    const lineType = getLineType(line, options.leadingPersianPrefix)

    if (lineType === "paragraph" && !options.alignRtlParagraphs) {
      let j = i
      const paragraphLines: string[] = []
      while (
        j < lines.length &&
        !isLineFence(lines[j]!) &&
        !isIndentedCode(lines[j]!) &&
        lines[j]!.trim() &&
        getLineType(lines[j]!, options.leadingPersianPrefix) === "paragraph"
      ) {
        paragraphLines.push(lines[j]!)
        j++
      }

      const paragraphText = paragraphLines.join("\n")
      const withDigits = applyDigitMode(paragraphText, options.digitMode)

      if (mode === "off") {
        const splitFormatted = withDigits.split("\n")
        for (let k = 0; k < paragraphLines.length; k++) {
          formattedLines[i + k] = splitFormatted[k] ?? ""
        }
      } else {
        const analysis = analyzeDirection(withDigits, options)
        const forcedDirection = options.forceDirection === "auto" ? undefined : options.forceDirection
        const direction = forcedDirection ?? (analysis.direction === "rtl" ? "rtl" : "ltr")

        if (mode === "auto" && direction !== "rtl") {
          const splitFormatted = withDigits.split("\n")
          for (let k = 0; k < paragraphLines.length; k++) {
            formattedLines[i + k] = splitFormatted[k] ?? ""
          }
        } else {
          const isolatedText = isolate(isolateInlineCode(withDigits), direction)
          const splitFormatted = isolatedText.split("\n")
          for (let k = 0; k < paragraphLines.length; k++) {
            formattedLines[i + k] = splitFormatted[k] ?? ""
          }
        }
      }
      i = j
    } else {
      if (lineType === "table") {
        let j = i
        const tableLineIndices: number[] = []
        const tableLines: string[] = []
        while (j < lines.length && isMarkdownTableRow(lines[j]!)) {
          tableLineIndices.push(j)
          tableLines.push(lines[j]!)
          j++
        }

        const columnDirs = computeColumnDirections(tableLines, options)

        for (let k = 0; k < tableLineIndices.length; k++) {
          const idx = tableLineIndices[k]!
          const withDigits = applyDigitMode(lines[idx]!, options.digitMode)
          if (mode === "off") {
            formattedLines[idx] = withDigits
          } else {
            formattedLines[idx] = formatMarkdownLine(withDigits, "rtl", options, columnDirs)
          }
        }
        i = j
      } else {
        const withDigits = applyDigitMode(line, options.digitMode)
        if (mode === "off") {
          formattedLines[i] = withDigits
        } else {
          const analysis = analyzeDirection(withDigits, options)
          const forcedDirection = options.forceDirection === "auto" ? undefined : options.forceDirection
          const listRtl = options.language !== "none" && isRtlOrderedListLine(withDigits, options.leadingPersianPrefix)
          const direction = listRtl ? "rtl" : (forcedDirection ?? (analysis.direction === "rtl" ? "rtl" : "ltr"))

          if (mode === "auto" && direction !== "rtl") {
            formattedLines[i] = withDigits
          } else {
            formattedLines[i] = formatMarkdownLine(withDigits, direction, options)
          }
        }
        i++
      }
    }
  }

  let result = ""
  for (let i = 0; i < lines.length; i++) {
    result += (formattedLines[i] ?? "") + (newlines[i] ?? "")
  }
  return result
}

function getLineType(line: string, anchorPrefix = ""): "heading" | "blockquote" | "list" | "table" | "paragraph" {
  if (isMarkdownTableRow(line)) return "table"
  const trimmed = line.trimStart()
  if (/^#{1,6}\s/u.test(trimmed)) return "heading"
  if (trimmed.startsWith(">")) return "blockquote"
  const anchored = stripAnchorPrefix(trimmed, anchorPrefix)
  if (/^(?:[-*+] |[0-9\u0660-\u0669\u06f0-\u06f9]+\. )/u.test(anchored)) return "list"
  return "paragraph"
}

function stripAnchorPrefix(line: string, anchorPrefix: string) {
  const prefix = anchorPrefix.trim()
  if (!prefix) return line
  return line.startsWith(`${prefix} `) || line.startsWith(`${prefix}\t`)
    ? line.slice(prefix.length).trimStart()
    : line
}

function isLineFence(line: string): boolean {
  const trimmed = line.trimStart()
  return trimmed.startsWith("```") || trimmed.startsWith("~~~")
}

export function stripDirectionalControls(text: string): string {
  return text.replace(DIRECTIONAL_CONTROLS, "")
}

export function hasDirectionalIsolates(text: string): boolean {
  return ISOLATES.test(text)
}

const LEADING_MARKUP = /^([ \t]*(?:(?:#{1,6}[ \t]+)|(?:>[ \t]?)|(?:[-*+][ \t]+)|(?:[0-9\u0660-\u0669\u06f0-\u06f9]+\.[ \t]+))*(?:(?:\*\*|__|\*|_|~~))?)/u
const LEADING_BIDI = /^[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]*/u
const LEADING_ENGLISH_WORD = /^[A-Za-z][A-Za-z0-9'\u2019_-]*/u

/**
 * Adds a short RTL anchor to every line that would otherwise begin with an
 * English word. It also repairs lines whose existing isolate starts without a
 * leading RLM, because a line beginning with RLI is laid out as an LTR
 * paragraph by bidi-aware terminals. Leading whitespace and Markdown markers
 * are preserved so headings, lists, quotes and emphasis stay valid. Fenced and
 * indented code lines are left untouched.
 */
export function guardLeadingEnglish(text: string, prefix: string, anchorAllLines = false, wrapColumn = 0): string {
  if (!text) return text
  const cleanedPrefix = prefix.trim()
  if (!cleanedPrefix) return text
  const invisiblePrefix = /^[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]$/u.test(cleanedPrefix)
  const separator = invisiblePrefix ? "" : " "
  const parts = text.split(/(\r?\n)/)
  let fence: string | undefined

  for (let index = 0; index < parts.length; index += 2) {
    let line = parts[index] ?? ""
    const trimmed = line.trimStart()
    const marker = trimmed.startsWith("```") ? "```" : trimmed.startsWith("~~~") ? "~~~" : ""

    if (fence) {
      if (marker && trimmed.startsWith(fence)) fence = undefined
      continue
    }
    if (marker) {
      fence = marker
      continue
    }
    if (isIndentedCode(line)) continue

    const tag = line.match(/^§\d+§[ \t]*/u)?.[0] ?? ""
    const body = line.slice(tag.length)
    if (anchorAllLines) {
      if (!body.trim()) continue
      const cleanedBody = body.replace(LEADING_BIDI, "")
      const alreadyAnchored =
        cleanedBody.startsWith(`${cleanedPrefix} `) || cleanedBody.startsWith(`${cleanedPrefix}\t`)
      const localizedBody = alreadyAnchored ? cleanedBody : localizeRtlOrderedListMarker(cleanedBody)
      if (alreadyAnchored) {
        parts[index] = anchorInlineEnglish(`${tag}${localizedBody}`, cleanedPrefix)
        continue
      }
      const usableWidth = wrapColumn > 0 ? wrapColumn - visualWidth(`${cleanedPrefix}${separator}`) : 0
      const segments =
        usableWidth > 0 ? wrapAnchoredText(localizedBody, usableWidth) : [localizedBody]
      parts[index] = segments
        .map((segment, segmentIndex) =>
          anchorInlineEnglish(
            `${segmentIndex === 0 ? tag : ""}${cleanedPrefix}${separator}${segment}`,
            cleanedPrefix,
          ),
        )
        .join("\n")
      continue
    }
    const leading = body.match(LEADING_MARKUP)?.[1] ?? ""
    const prefixPart = `${tag}${leading}`
    let rest = body.slice(leading.length)
    const existingControls = rest.match(LEADING_BIDI)?.[0] ?? ""
    const firstIsolate = existingControls.search(/[\u2066\u2067]/u)
    const firstAnchor = existingControls.search(/[\u200F\u061C]/u)
    if (firstIsolate !== -1 && (firstAnchor === -1 || firstAnchor > firstIsolate)) {
      rest = `${RLM}${rest}`
    }

    const controls = rest.match(LEADING_BIDI)?.[0] ?? ""
    const visible = rest.slice(controls.length)
    const orderedRtl =
      /[0-9\u0660-\u0669\u06f0-\u06f9]+\.[ \t]/u.test(leading) &&
      RTL_LETTER.test(line) &&
      !/^[\u0600-\u06FF]/u.test(visible) &&
      !visible.startsWith(cleanedPrefix)
    let formattedLine: string
    if (orderedRtl) {
      const localizedLeading = localizeRtlOrderedListMarker(leading)
      const indent = localizedLeading.match(/^[ \t]*/u)?.[0] ?? ""
      formattedLine = `${tag}${indent}${cleanedPrefix}${separator}${localizedLeading.slice(indent.length)}${controls}${visible}`
    } else if (!LEADING_ENGLISH_WORD.test(visible)) {
      formattedLine = `${prefixPart}${rest}`
    } else {
      const alreadyAnchored =
        /^[\u0600-\u06FF]/u.test(visible) ||
        (invisiblePrefix ? controls.includes(cleanedPrefix) : visible.startsWith(cleanedPrefix))
      formattedLine = alreadyAnchored
        ? `${prefixPart}${rest}`
        : `${prefixPart}${controls}${cleanedPrefix}${separator}${visible}`
    }
    parts[index] = anchorInlineEnglish(formattedLine, cleanedPrefix)
  }

  return parts.join("")
}

const RTL_TEXT = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u
const RTL_LETTER = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/u
const PROTECTED_INLINE = /`[^`\n]*`|\u2066[^\u2069\n]*\u2069|!?\[[^\]\n]*\]\([^)\n]*\)|https?:\/\/[^\s<>()]+|www\.[^\s<>()]+|<[^>\n]+>|\/[A-Za-z0-9._~\-/]+/gu
const INLINE_ENGLISH_RUN = /(^|[ \t])([A-Za-z][A-Za-z0-9'\u2019_-]*(?:[ \t]+[A-Za-z][A-Za-z0-9'\u2019_-]*)*)(?=[ \t]|$|[.,;:!?،؛»)”])/gu

function anchorInlineEnglish(text: string, prefix: string): string {
  if (!RTL_TEXT.test(text)) return text
  const parts: string[] = []
  let last = 0
  for (const match of text.matchAll(PROTECTED_INLINE)) {
    parts.push(anchorEnglishRuns(text.slice(last, match.index), prefix))
    parts.push(match[0])
    last = (match.index ?? 0) + match[0].length
  }
  parts.push(anchorEnglishRuns(text.slice(last), prefix))
  return parts.join("")
}

function anchorEnglishRuns(text: string, prefix: string): string {
  return text.replace(INLINE_ENGLISH_RUN, (full, lead: string, phrase: string, offset: number, whole: string) => {
    const start = offset + lead.length
    const before = whole.slice(Math.max(0, start - prefix.length - 1), start)
    if (before === `${prefix} ` || before === prefix) return full
    return `${lead}${RLM}${LRI}${phrase}${PDI}`
  })
}

function wrapAnchoredText(text: string, maxWidth: number): string[] {
  if (visualWidth(text) <= maxWidth) return [text]
  const tokens: string[] = []
  let current = ""
  let fence = ""
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!
    if (char === "`") {
      let run = 1
      while (text[index + run] === "`") run += 1
      const marker = "`".repeat(run)
      if (!fence) fence = marker
      else if (fence === marker) fence = ""
      current += marker
      index += run - 1
      continue
    }
    if (!fence && (char === " " || char === "\t")) {
      if (current) {
        tokens.push(current)
        current = ""
      }
      continue
    }
    current += char
  }
  if (current) tokens.push(current)
  if (!tokens.length) return [text]

  const lines: string[] = []
  let line = ""
  for (const token of tokens) {
    const candidate = line ? `${line} ${token}` : token
    if (line && visualWidth(candidate) > maxWidth) {
      lines.push(line)
      line = token
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}

export function systemPrompt(options: NormalizedRtlOptions): string | undefined {
  if (!options.enabled || options.systemGuidance === false) return undefined
  if (options.language === "none") return undefined
  if (typeof options.systemGuidance === "string") return options.systemGuidance

  const language = options.language === "auto" ? "the user's RTL language" : languageName(options.language)
  const guidance = [
    "RTL language support is active.",
    `When the user writes in ${language}, answer in that same language unless they explicitly ask otherwise.`,
    "When the user writes Persian, reason and plan in Persian as well.",
    "Preserve Markdown structure while making RTL prose natural and readable.",
    "Keep code blocks, shell commands, file paths, identifiers, URLs, logs, and API names left-to-right and unchanged.",
    "Do not translate code, command output, stack traces, package names, or file names unless the user explicitly asks for translation.",
    "For mixed RTL/LTR text, keep technical tokens close to their explanation and avoid reordering punctuation around code spans.",
    "Do not insert bidi control characters manually; the plugin handles visual layout.",
  ]

  if (options.avoidLeadingEnglish && !options.anchorAllLines) {
    guidance.push("When the user writes Persian, start every non-code line of a reply with a Persian word; never start a line with an English word.")
  }

  if (options.includeLanguageHint) {
    guidance.splice(1, 0, `RTL language context: ${language}.`)
  }

  return guidance.join("\n")
}

export function languageName(language: LanguageOption): string {
  switch (language) {
    case "ar":
      return "Arabic"
    case "fa":
      return "Persian"
    case "he":
      return "Hebrew"
    case "ur":
      return "Urdu"
    case "ps":
      return "Pashto"
    case "sd":
      return "Sindhi"
    case "yi":
      return "Yiddish"
    case "dv":
      return "Divehi"
    case "ug":
      return "Uyghur"
    case "ku":
      return "Kurdish"
    case "none":
      return "left-to-right text"
    case "auto":
      return "auto-detected RTL text"
  }
}

export function statusText(options: NormalizedRtlOptions): string {
  return [
    `enabled=${String(options.enabled)}`,
    `language=${options.language}`,
    `user=${options.isolateUserMessages}`,
    `assistant=${options.isolateAssistantText}`,
    `tools=${options.isolateToolOutput}`,
    `digits=${options.digitMode}`,
    `force=${options.forceDirection}`,
    `align=${String(options.alignRtlParagraphs)}`,
    `wrap=${options.wrapRtlMarkdown}`,
    `opening=${String(options.avoidLeadingEnglish)}`,
  ].join(" ")
}

export function isRtlLanguage(language: LanguageOption): language is RtlLanguage {
  return RTL_LANGUAGES.includes(language as RtlLanguage)
}

function formatMarkdownLine(line: string, direction: "rtl" | "ltr", options: NormalizedRtlOptions, columnDirections?: ("rtl" | "ltr")[]) {
  if (isMarkdownTableRow(line)) return formatMarkdownTableRow(line, options, columnDirections)

  const sourceLine = direction === "rtl" ? localizeRtlOrderedListMarker(line) : line
  const { marker, content } = splitMarkdownLine(sourceLine)
  if (!content.trim()) return sourceLine
  const formattedContent = direction === "rtl" ? isolateInlineCode(content) : content
  if (direction === "rtl" && options.alignRtlParagraphs) {
    return alignRtlContent(marker, formattedContent, options)
  }
  return `${marker}${isolate(formattedContent, direction)}`
}

function localizeRtlOrderedListMarker(line: string) {
  return line.replace(/^([ \t]*)([0-9\u0660-\u0669\u06f0-\u06f9]+)\.([ \t]+)/u, (_, indent: string, digits: string, space: string) => {
    const localized = [...digits].map((digit) => convertDigit(digit, "eastern-arabic")).join("")
    return `${indent}${localized}.${space}`
  })
}

/**
 * Ordered list items that contain Persian/Arabic text are kept RTL even when
 * code identifiers dominate the line; otherwise the marker stays Latin and the
 * list is laid out left-to-right.
 */
function isRtlOrderedListLine(line: string, anchorPrefix = "") {
  const trimmed = line.trimStart()
  const anchored = stripAnchorPrefix(trimmed, anchorPrefix)
  return /^[0-9\u0660-\u0669\u06f0-\u06f9]+\.[ \t]+\S/u.test(anchored) && RTL_LETTER.test(line)
}

function splitMarkdownLine(line: string) {
  const prefix = line.match(/^(\s*(?:(?:[-*+] |\d+\. |#{1,6} |> )?))(.*)$/u)
  if (!prefix) return { marker: "", content: line }
  return { marker: prefix[1] ?? "", content: prefix[2] ?? "" }
}

function isMarkdownTableRow(line: string) {
  const trimmed = line.trim()
  if (!trimmed.startsWith("|") || !trimmed.endsWith("|")) return false
  return trimmed.slice(1, -1).includes("|")
}

function isMarkdownTableSeparatorCell(cell: string) {
  return /^\s*:?-{3,}:?\s*$/u.test(cell)
}

function formatMarkdownTableRow(line: string, options: NormalizedRtlOptions, columnDirections?: ("rtl" | "ltr")[]) {
  const leading = line.match(/^\s*/u)?.[0] ?? ""
  const trimmed = line.trim()
  const cells = trimmed.slice(1, -1).split("|")
  const formatted = cells.map((cell, colIndex) => {
    if (isMarkdownTableSeparatorCell(cell)) return cell
    const leadingCell = cell.match(/^\s*/u)?.[0] ?? ""
    const trailingCell = cell.match(/\s*$/u)?.[0] ?? ""
    const content = cell.trim()
    if (!content) return cell
    const direction = columnDirections?.[colIndex] ?? (analyzeDirection(content, options).direction === "rtl" ? "rtl" : "ltr")
    return `${leadingCell}${isolate(isolateInlineCode(content), direction)}${trailingCell}`
  })

  return `${leading}|${formatted.join("|")}|`
}

function parseTableCells(line: string): string[] {
  const trimmed = line.trim()
  return trimmed.slice(1, -1).split("|")
}

function computeColumnDirections(tableLines: string[], options: NormalizedRtlOptions): ("rtl" | "ltr")[] {
  const allCells: string[][] = []
  for (const line of tableLines) {
    const cells = parseTableCells(line)
    if (cells.every((c) => isMarkdownTableSeparatorCell(c))) continue
    allCells.push(cells)
  }

  if (!allCells.length) return []

  const columnCount = Math.max(...allCells.map((row) => row.length))
  const directions: ("rtl" | "ltr")[] = []

  for (let col = 0; col < columnCount; col++) {
    let rtlCount = 0
    let ltrCount = 0
    for (const row of allCells) {
      const content = (row[col] ?? "").trim()
      if (!content) continue
      const dir = analyzeDirection(content, options).direction
      if (dir === "rtl") rtlCount++
      else if (dir === "ltr") ltrCount++
    }
    directions.push(rtlCount >= ltrCount && rtlCount > 0 ? "rtl" : "ltr")
  }

  return directions
}

function isolateInlineCode(text: string): string {
  return text.replace(/(`+)(.+?)\1/g, (match, backticks, content) => {
    if (content.startsWith(LRI) && content.endsWith(PDI)) {
      return match
    }
    return `${backticks}${LRI}${content}${PDI}${backticks}`
  })
}

function alignRtlContent(marker: string, content: string, options: NormalizedRtlOptions) {
  const chunks = wrapVisualText(content.trim(), options.rtlWrapColumn)
  const continuationMarker = marker.replace(/\S/gu, NBSP)

  return chunks
    .map((chunk, index) => {
      const prefix = index === 0 ? marker : continuationMarker
      const isolated = isolate(chunk, "rtl")
      const padding = Math.max(0, options.rtlAlignColumn - visualWidth(chunk) - visualWidth(prefix))
      return `${prefix}${NBSP.repeat(padding)}${isolated}`
    })
    .join("\n")
}

function isolate(text: string, direction: "rtl" | "ltr") {
  // A leading RLM establishes an RTL paragraph base before the isolate. Without
  // it, a line starting with RLI (or with Latin text inside the isolate) is
  // treated as a left-to-right paragraph and stays left-aligned in bidi-aware
  // terminals.
  const startControl = direction === "rtl" ? RLM + RLI : LRI
  const leadingMatch = text.match(/^(\s*(?:\*\*|\*|__|_|~~)+)/)
  const trailingMatch = text.match(/((?:\*\*|\*|__|_|~~)+\s*)$/)

  let prefix = ""
  let suffix = ""
  let content = text

  if (leadingMatch) {
    prefix = leadingMatch[1]!
    content = content.slice(prefix.length)
  }

  if (trailingMatch) {
    suffix = trailingMatch[1]!
    content = content.slice(0, -suffix.length)
  }

  return `${prefix}${startControl}${content}${PDI}${suffix}`
}

function wrapMarkdownRtl(text: string, mode: IsolationMode, options: NormalizedRtlOptions) {
  return splitMarkdownBlocks(text)
    .map((block) => {
      if (block.kind !== "text") return block.value
      const subBlocks = block.value.split(/((?:\r?\n){2,})/)
      return subBlocks
        .map((subBlock, index) => {
          if (index % 2 !== 0) return subBlock
          if (!subBlock.trim()) return subBlock
          const body = formatRtlTextWithoutMarkdownWrapper(subBlock, mode, options)
          if (options.wrapRtlMarkdown !== "always" && analyzeDirection(subBlock, options).direction !== "rtl") return body
          return `<div dir="rtl" align="right">\n\n${body.trim()}\n\n</div>`
        })
        .join("")
    })
    .join("")
}

function formatRtlTextWithoutMarkdownWrapper(text: string, mode: IsolationMode, options: NormalizedRtlOptions) {
  return formatRtlText(text, mode, { ...options, wrapRtlMarkdown: "off" })
}

function preserveTrailingBlankLines(text: string) {
  const match = text.match(/(?:\r?\n)+$/u)
  return match?.[0] ?? ""
}

type MarkdownBlock =
  | {
      kind: "text"
      value: string
    }
  | {
      kind: "raw"
      value: string
    }

function splitMarkdownBlocks(text: string): MarkdownBlock[] {
  const lines = text.split(/(\r?\n)/)
  const blocks: MarkdownBlock[] = []
  let current = ""
  let inFence = false
  let fence = ""

  function pushText() {
    if (!current) return
    blocks.push({ kind: "text", value: current })
    current = ""
  }

  function pushRaw(value: string) {
    blocks.push({ kind: "raw", value })
  }

  for (let index = 0; index < lines.length; index += 2) {
    const line = lines[index] ?? ""
    const newline = lines[index + 1] ?? ""
    const fullLine = `${line}${newline}`
    const trimmed = line.trimStart()
    const fenceStart = trimmed.startsWith("```") ? "```" : trimmed.startsWith("~~~") ? "~~~" : ""

    if (inFence) {
      current += fullLine
      if (fence && trimmed.startsWith(fence)) {
        pushRaw(current)
        current = ""
        inFence = false
        fence = ""
      }
      continue
    }

    if (fenceStart) {
      pushText()
      current = fullLine
      inFence = true
      fence = fenceStart
      continue
    }

    if (!line.trim()) {
      current += fullLine
      pushText()
      continue
    }

    current += fullLine
  }

  if (current) {
    blocks.push({ kind: inFence ? "raw" : "text", value: current })
  }

  return blocks
}

function canWrapMarkdownBlock(block: string) {
  const lines = block.split(/\r?\n/u).filter((line) => line.trim())
  if (!lines.length) return false

  return lines.every((line) => {
    const trimmed = line.trimStart()
    if (/^(#{1,6}\s|>\s?|[-*+]\s|[0-9\u0660-\u0669\u06f0-\u06f9]+\.\s)/u.test(trimmed)) return false
    if (/^\|.*\|\s*$/u.test(trimmed)) return false
    if (/^<\/?[A-Za-z][^>]*>/u.test(trimmed)) return false
    if (isIndentedCode(line)) return false
    return true
  })
}

function isAlreadyIsolated(text: string) {
  const value = text.trim()
  return (value.startsWith(RLI) || value.startsWith(LRI)) && value.endsWith(PDI)
}

function isIndentedCode(line: string) {
  return /^\s{4,}\S/u.test(line) && !/^\s{4,}[-*+]\s/u.test(line)
}

function applyDigitMode(text: string, mode: DigitMode): string {
  if (mode === "preserve") return text
  return text.replace(/[0-9\u0660-\u0669\u06f0-\u06f9]/gu, (digit) => convertDigit(digit, mode))
}

function wrapVisualText(text: string, column: number) {
  const words = text.split(/\s+/u).filter(Boolean)
  const lines: string[] = []
  let current = ""

  for (const word of words) {
    const pieces = splitLongWord(word, column)
    for (const piece of pieces) {
      if (!current) {
        current = piece
        continue
      }
      const next = `${current} ${piece}`
      if (visualWidth(next) <= column) {
        current = next
        continue
      }
      lines.push(current)
      current = piece
    }
  }

  if (current) lines.push(current)
  return lines.length ? lines : [text]
}

function splitLongWord(word: string, column: number) {
  if (visualWidth(word) <= column) return [word]

  const chunks: string[] = []
  let current = ""
  for (const char of word) {
    if (current && visualWidth(`${current}${char}`) > column) {
      chunks.push(current)
      current = char
      continue
    }
    current += char
  }
  if (current) chunks.push(current)
  return chunks
}

function visualWidth(text: string) {
  let width = 0
  for (const char of stripDirectionalControls(text)) {
    if (/\p{Mark}/u.test(char)) continue
    const code = char.codePointAt(0) ?? 0
    width += isWideCodePoint(code) ? 2 : 1
  }
  return width
}

function isWideCodePoint(code: number) {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    code === 0x2329 ||
    code === 0x232a ||
    (code >= 0x2e80 && code <= 0xa4cf && code !== 0x303f) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe19) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x1f300 && code <= 0x1faff)
  )
}

function convertDigit(digit: string, mode: Exclude<DigitMode, "preserve">): string {
  const code = digit.codePointAt(0) ?? 0
  let value = 0
  if (code >= 0x30 && code <= 0x39) value = code - 0x30
  else if (code >= 0x660 && code <= 0x669) value = code - 0x660
  else if (code >= 0x6f0 && code <= 0x6f9) value = code - 0x6f0

  if (mode === "latin") return String(value)
  if (mode === "arabic-indic") return String.fromCodePoint(0x660 + value)
  return String.fromCodePoint(0x6f0 + value)
}

function countMatches(text: string, pattern: RegExp) {
  pattern.lastIndex = 0
  let count = 0
  while (pattern.exec(text)) count++
  return count
}

function readBoolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback
}

function readPrefix(value: unknown, fallback: string) {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  return trimmed ? trimmed : fallback
}

function readNumber(value: unknown, fallback: number, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

function readSystemGuidance(value: unknown, fallback: boolean | string) {
  if (typeof value === "boolean" || typeof value === "string") return value
  return fallback
}

function readIsolation(value: unknown, fallback: IsolationMode): IsolationMode {
  if (value === true) return "auto"
  if (value === false) return "off"
  if (value === "off" || value === "auto" || value === "always") return value
  return fallback
}

function readLanguage(value: unknown, fallback: LanguageOption): LanguageOption {
  if (value === "auto" || value === "none" || isRtlLanguage(value as LanguageOption)) return value as LanguageOption
  return fallback
}

function readDigitMode(value: unknown, fallback: DigitMode): DigitMode {
  if (value === "preserve" || value === "latin" || value === "arabic-indic" || value === "eastern-arabic") return value
  return fallback
}

function readForceDirection(value: unknown, fallback: ForceDirection): ForceDirection {
  if (value === "auto" || value === "rtl" || value === "ltr") return value
  return fallback
}

function readRtlWrapper(value: unknown, fallback: RtlWrapper): RtlWrapper {
  if (value === "off" || value === "auto" || value === "always") return value
  return fallback
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
