/**
 * Directories a fixture's framework writes when it builds. They are not
 * fixture source: provenance skips them, and lint, format and git ignore
 * them. turbo.json and .gitignore can't import this list, so a test checks
 * they cover it.
 */
export const buildOutputs = [
  ".astro",
  ".next",
  ".nuxt",
  ".nuxt-baseline",
  ".output",
  ".output-baseline",
  ".svelte-kit",
  ".svelte-kit-baseline",
  ".tanstack",
  "build",
  "build-baseline",
  "dist",
  "dist-baseline",
] as const;
