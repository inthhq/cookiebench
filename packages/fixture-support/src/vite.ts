import { pageCSS, pageHTML } from "./page.ts";

// Plugins for the fixtures Vite builds. They are typed by shape, so this
// package needs no Vite dependency of its own.

/** Inlines the article's stylesheet into every HTML entry. */
export const pageStyle = () => ({
  name: "cookiebench-page-style",
  transformIndexHtml: () => [
    { children: pageCSS, injectTo: "head" as const, tag: "style" },
  ],
});

/** Renders the article into `<div id="content"></div>` with its stylesheet. */
export const staticPage = () => ({
  name: "cookiebench-static-page",
  transformIndexHtml: {
    handler: (html: string) => ({
      html: html.replace(
        '<div id="content"></div>',
        `<div id="content">${pageHTML}</div>`
      ),
      tags: [{ children: pageCSS, injectTo: "head" as const, tag: "style" }],
    }),
    order: "pre" as const,
  },
});

/**
 * The c15t and Inth `consentManifest` plugins add their /init prefetch to
 * every HTML entry. The baseline page has no consent manager, so it must not
 * send /init.
 */
export const baselineWithoutPrefetch = () => ({
  name: "baseline-without-prefetch",
  transformIndexHtml: {
    handler: (html: string, { filename }: { filename: string }) =>
      filename.endsWith("baseline.html")
        ? html.replace(
            /<script id="(?:inth|c15t)-initial-data-prefetch">[\s\S]*?<\/script>/u,
            ""
          )
        : html,
    order: "post" as const,
  },
});
