import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { isVendor } from "./products.ts";
import type { Vendor } from "./products.ts";

/** The fixture server; run it with `node <serveScript> ...serveArgs(options)`. */
export const serveScript = fileURLToPath(new URL("serve.ts", import.meta.url));

export interface ServeOptions {
  /** The no-CMP page, such as `/baseline` or `/baseline/`. */
  readonly baselinePath: string;
  /** Sets `x-vercel-ip-country` on upstream requests, as Vercel's edge does. */
  readonly geoCountry?: string;
  readonly port: number;
  /** Serves a built directory, or proxies a production server it starts. */
  readonly serve:
    | { readonly static: string }
    | { readonly baselineEntry?: string; readonly command: readonly string[] };
  /** Also listens over HTTPS here, with the runner's certificate. */
  readonly tlsPort?: number;
  /** Injects `?cmp=<vendor>` into the baseline page; these install after hydration. */
  readonly vendors?: { readonly afterHydration: readonly Vendor[] };
}

export function serveArgs(options: ServeOptions): string[] {
  const { serve } = options;
  return [
    "--port",
    String(options.port),
    "--baseline-path",
    options.baselinePath,
    ...(options.geoCountry ? ["--geo-country", options.geoCountry] : []),
    ...(options.tlsPort === undefined
      ? []
      : ["--tls-port", String(options.tlsPort)]),
    ...(options.vendors
      ? [
          "--vendors",
          ...options.vendors.afterHydration.flatMap((name) => [
            "--after-hydration",
            name,
          ]),
        ]
      : []),
    ...("static" in serve
      ? ["--static", serve.static]
      : [
          ...(serve.baselineEntry
            ? ["--baseline-entry", serve.baselineEntry]
            : []),
          "--",
          ...serve.command,
        ]),
  ];
}

function portOption(value: string | undefined, flag: string) {
  const port = Number(value);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`Expected ${flag} between 1 and 65535.`);
  }
  return port;
}

export function parseServeArgs(args: readonly string[]): ServeOptions {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args: [...args],
    options: {
      "after-hydration": { multiple: true, type: "string" },
      "baseline-entry": { type: "string" },
      "baseline-path": { type: "string" },
      "geo-country": { type: "string" },
      port: { type: "string" },
      static: { type: "string" },
      "tls-port": { type: "string" },
      vendors: { default: false, type: "boolean" },
    },
  });
  const baselinePath = values["baseline-path"];
  if (!baselinePath?.startsWith("/")) {
    throw new Error("Expected --baseline-path, such as /baseline.");
  }
  const afterHydration = values["after-hydration"] ?? [];
  const unknown = afterHydration.filter((name) => !isVendor(name));
  if (unknown.length > 0) {
    throw new Error(`Unknown CMP ${unknown.join(", ")} in --after-hydration.`);
  }
  if (!values.static && positionals.length === 0) {
    throw new Error("Expected --static directory or -- production command.");
  }
  return {
    baselinePath,
    ...(values["geo-country"] ? { geoCountry: values["geo-country"] } : {}),
    port: portOption(values.port, "--port"),
    serve: values.static
      ? { static: values.static }
      : {
          ...(values["baseline-entry"]
            ? { baselineEntry: values["baseline-entry"] }
            : {}),
          command: positionals,
        },
    ...(values["tls-port"] === undefined
      ? {}
      : { tlsPort: portOption(values["tls-port"], "--tls-port") }),
    ...(values.vendors
      ? { vendors: { afterHydration: afterHydration.filter(isVendor) } }
      : {}),
  };
}
