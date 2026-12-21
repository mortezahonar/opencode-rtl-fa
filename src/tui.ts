/*
 * opencode-rtl-fa — TUI commands.
 * Copyright (C) 2026 Morteza Honar. GPL-2.0-or-later.
 * Derived from opencode-rtl (MIT); see THIRD_PARTY_NOTICES.md.
 */

// Type-only: `Plugin.define` is an identity function, and keeping the import
// erased leaves the built plugin with no runtime dependencies to resolve.
import type * as Plugin from "@opencode/plugin/tui/plugin"
import { PLUGIN_ID, analyzeDirection, normalizeOptions, statusText } from "./core.js"

const plugin: Plugin.Definition = {
  id: "opencode-rtl-fa.cli",
  setup(context) {
    const settings = normalizeOptions(context.options)

    const showStatus = () => {
      context.ui.toast.show({
        variant: settings.enabled ? "success" : "warning",
        title: "RTL FA",
        message: statusText(settings),
        duration: 6000,
      })
    }

    const analyzeSample = () => {
      const sample = "سلام opencode"
      const analysis = analyzeDirection(sample, settings)
      context.ui.toast.show({
        variant: analysis.direction === "rtl" ? "success" : "warning",
        title: "RTL sample",
        message: `direction=${analysis.direction} language=${analysis.language} ratio=${analysis.rtlRatio.toFixed(2)}`,
        duration: 6000,
      })
    }

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "rtl-fa.status",
          title: "RTL FA: Show Status",
          description: "Show current opencode-rtl-fa settings.",
          group: "RTL FA",
          palette: true,
          slash: { name: "rtl-fa-status" },
          run: showStatus,
        },
        {
          id: "rtl-fa.sample",
          title: "RTL FA: Analyze Sample",
          description: "Run RTL detection against a mixed Persian/LTR sample.",
          group: "RTL FA",
          palette: true,
          slash: { name: "rtl-fa-sample" },
          run: analyzeSample,
        },
      ],
    }))

    if (settings.notifyOnStart || settings.debug) {
      context.ui.toast.show({
        variant: settings.enabled ? "success" : "warning",
        title: "RTL FA loaded",
        message: statusText(settings),
        duration: 6000,
      })
    }
  },
}

export default plugin
