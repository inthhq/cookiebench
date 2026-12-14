import { spawn } from "node:child_process";
import { once } from "node:events";
import { globSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, request } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer as createTlsServer } from "node:https";
import type { AddressInfo } from "node:net";

import {
  BRIDGE_GLOBAL,
  fixtureRoutes,
  TLS_ENV,
} from "@cookiebench/schema/protocol";

import { competitorBootstrap } from "./competitor-bootstrap.ts";
import {
  cachedRepresentations,
  encodingMisses,
  upstreamValidators,
} from "./compression.ts";
import { geoCountryHeaders } from "./geo-country.ts";
import { pageAssetResponse } from "./page-assets.ts";
import { isVendor, vendors } from "./products.ts";
import { forwardResponse } from "./proxy-response.ts";
import { parseServeArgs } from "./serve-args.ts";
import { createStaticResponder } from "./static-response.ts";

const options = parseServeArgs(process.argv.slice(2));
const { baselinePath, port, serve, tlsPort } = options;
/** The baseline page's routes, with or without the trailing slash. */
const baselineRoot = baselinePath.replace(/\/$/u, "");
const geoHeaders = geoCountryHeaders(options.geoCountry);
// With --vendors, the baseline document with ?cmp=<vendor> carries that
// vendor's bootstrap, so every CMP runs on one page, build and server per
// framework. Vendors named by --after-hydration install once the page has
// hydrated.
const afterHydration = new Set(options.vendors?.afterHydration);
const vendorBootstraps = new Map(
  options.vendors
    ? Object.keys(vendors)
        .filter(isVendor)
        .map(
          (name) =>
            [
              name,
              competitorBootstrap(name, {
                afterHydration: afterHydration.has(name),
              }),
            ] as const
        )
    : []
);
// The runner creates a run-scoped certificate for hosts it maps to this server.
const tlsCertificate =
  tlsPort === undefined
    ? undefined
    : (() => {
        const cert = process.env[TLS_ENV.cert];
        const key = process.env[TLS_ENV.key];
        if (!cert || !key) {
          throw new Error(
            `--tls-port requires ${TLS_ENV.cert} and ${TLS_ENV.key} from the runner.`
          );
        }
        return { cert: readFileSync(cert), key: readFileSync(key) };
      })();
/** A port nothing listens on yet, for a framework server this process starts. */
async function freePort() {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port: free } = probe.address() as AddressInfo;
  probe.close();
  await once(probe, "close");
  return free;
}
/** Framework production servers read HOST and PORT, as on a hosting platform. */
const startUpstream = (
  upstreamCommand: string,
  upstreamArgs: string[],
  upstreamPort: number
) =>
  spawn(upstreamCommand, upstreamArgs, {
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(upstreamPort) },
    stdio: "inherit",
  });
const [command, ...args] = "command" in serve ? serve.command : [];
const baselineEntry = "command" in serve ? serve.baselineEntry : undefined;
// Browser priming cannot discover chunks loaded only on a failed save, such
// as the retry queue. Seed the proxy's content cache from the client builds.
// The framework still serves each request, so changed bytes are a cache miss.
if (command) {
  const chunks = globSync([
    "dist{,-baseline}/client/**/*.{js,mjs,css}",
    "build{,-baseline}/client/**/*.{js,mjs,css}",
    ".output{,-baseline}/public/**/*.{js,mjs,css}",
    ".next/static/**/*.{js,mjs,css}",
  ]);
  await Promise.all(
    chunks.map(async (file) =>
      cachedRepresentations(await readFile(file), file)
    )
  );
}
const upstreamPort = command ? await freePort() : undefined;
const child =
  command && upstreamPort !== undefined
    ? startUpstream(command, args, upstreamPort)
    : undefined;
const baselinePort = baselineEntry ? await freePort() : undefined;
const baselineChild =
  baselineEntry && baselinePort !== undefined
    ? startUpstream(process.execPath, [baselineEntry], baselinePort)
    : undefined;
const events: {
  token: string;
  category: string;
  id: string;
  timestamp: number;
  type: string;
  url: string;
}[] = [];
const serveStatic =
  "static" in serve ? createStaticResponder(serve.static) : undefined;
function servePageAsset(
  url: URL,
  incoming: IncomingMessage,
  outgoing: ServerResponse
) {
  const pageAsset = pageAssetResponse(
    url.pathname,
    incoming.headers["accept-encoding"],
    incoming.headers["if-none-match"]
  );
  if (pageAsset) {
    outgoing.writeHead(pageAsset.status, pageAsset.headers);
    outgoing.end(incoming.method === "HEAD" ? undefined : pageAsset.body);
    return true;
  }
  return false;
}
async function upstreamReady(upstream: number | undefined, path: string) {
  if (upstream === undefined) {
    return true;
  }
  try {
    const response = await fetch(`http://127.0.0.1:${upstream}${path}`);
    return response.ok;
  } catch {
    return false;
  }
}
async function sendHealth(outgoing: ServerResponse) {
  const upstreams = await Promise.all([
    upstreamReady(upstreamPort, "/"),
    upstreamReady(baselinePort, baselinePath),
  ]);
  const ready = upstreams.every(Boolean);
  outgoing.writeHead(ready ? 200 : 503);
  outgoing.end(ready ? "ready" : "starting");
}
function sendControlledLog(url: URL, outgoing: ServerResponse) {
  let rows: unknown;
  if (url.pathname === fixtureRoutes.controlledEvents) {
    rows = events.filter(
      (event) =>
        !url.searchParams.has("token") ||
        event.token === url.searchParams.get("token")
    );
  } else if (url.pathname === fixtureRoutes.encodingMisses) {
    // Representations built on demand since startup; the runner checks that
    // none happen while a measured visit is open.
    rows = encodingMisses();
  } else {
    return false;
  }
  outgoing.writeHead(200, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
  });
  outgoing.end(JSON.stringify(rows));
  return true;
}
function vendorInjection(url: URL) {
  const name = url.searchParams.get("cmp");
  if (name === null) {
    return;
  }
  if (url.pathname.replace(/\/$/u, "") !== baselineRoot) {
    return { error: "?cmp applies only to the baseline document" } as const;
  }
  const injection = isVendor(name) ? vendorBootstraps.get(name) : undefined;
  return injection
    ? { injection }
    : ({ error: `Unknown CMP ${name}` } as const);
}
function proxyHeaders(incoming: IncomingMessage) {
  // Upstreams send identity bytes so forwardResponse applies one compression
  // policy to every framework, as the static responder does for files.
  const ifNoneMatch = upstreamValidators(incoming.headers["if-none-match"]);
  return {
    ...incoming.headers,
    "accept-encoding": "identity",
    ...(ifNoneMatch === undefined ? {} : { "if-none-match": ifNoneMatch }),
    "x-forwarded-host": incoming.headers.host ?? `127.0.0.1:${port}`,
    "x-forwarded-proto": "encrypted" in incoming.socket ? "https" : "http",
    ...geoHeaders,
  };
}
async function handle(incoming: IncomingMessage, outgoing: ServerResponse) {
  const url = new URL(incoming.url ?? "/", `http://127.0.0.1:${port}`);
  outgoing.setHeader("Access-Control-Allow-Origin", "*");
  outgoing.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (incoming.method === "OPTIONS") {
    outgoing.writeHead(204);
    outgoing.end();
    return;
  }
  if (servePageAsset(url, incoming, outgoing)) {
    return;
  }
  if (url.pathname === fixtureRoutes.health) {
    await sendHealth(outgoing);
    return;
  }
  if (url.pathname === fixtureRoutes.controlledScript) {
    const event = {
      category: url.searchParams.get("category") ?? "measurement",
      id: url.searchParams.get("id") ?? "script",
      timestamp: Date.now(),
      token: url.searchParams.get("token") ?? "fixture",
      type: "script",
      url: url.href,
    };
    events.push(event);
    outgoing.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": "text/javascript",
    });
    outgoing.end(
      `window.${BRIDGE_GLOBAL} ??= {consent:'unset',allowedCategories:[],scripts:[]};window.${BRIDGE_GLOBAL}.scripts.push({id:${JSON.stringify(event.id)},category:${JSON.stringify(event.category)},at:performance.now()});`
    );
    return;
  }
  if (sendControlledLog(url, outgoing)) {
    return;
  }
  const vendor = vendorInjection(url);
  if (vendor && "error" in vendor) {
    outgoing.writeHead(400, { "Content-Type": "text/plain" });
    outgoing.end(vendor.error);
    return;
  }
  if (serveStatic) {
    await serveStatic(url, incoming, outgoing, vendor?.injection);
    return;
  }
  const isBaseline = baselineChild && url.pathname.startsWith(baselineRoot);
  const proxy = request(
    {
      headers: proxyHeaders(incoming),
      hostname: "127.0.0.1",
      method: incoming.method,
      path: incoming.url,
      port: isBaseline ? baselinePort : upstreamPort,
    },
    (response) => {
      forwardResponse(response, outgoing, {
        acceptEncoding: incoming.headers["accept-encoding"],
        injection: vendor?.injection,
        method: incoming.method,
        path: url.pathname,
      });
    }
  );
  // A navigation can close the browser connection before the framework
  // responds. Cancel the request before it can pipe into a closed stream.
  outgoing.once("close", () => {
    if (!outgoing.writableFinished) {
      proxy.destroy();
    }
  });
  proxy.on("error", () => {
    if (outgoing.destroyed || outgoing.headersSent) {
      outgoing.destroy();
      return;
    }
    outgoing.writeHead(503);
    outgoing.end("Production server starting");
  });
  incoming.pipe(proxy);
}
const server = createServer(handle);
// The HTTPS listener shares every route with the plain one, which keeps
// serving readiness and controlled logs to the runner.
const tlsServer = tlsCertificate
  ? createTlsServer(tlsCertificate, handle)
  : undefined;
let stopping = false;
const stop = () => {
  if (stopping) {
    return;
  }
  stopping = true;
  child?.kill("SIGTERM");
  baselineChild?.kill("SIGTERM");
  server.close();
  server.closeAllConnections();
  tlsServer?.close();
  tlsServer?.closeAllConnections();
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
const onUpstreamError = (error: Error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
  stop();
};
const onUpstreamExit = (code: number | null) => {
  if (!stopping) {
    process.exitCode = code ?? 1;
    stop();
  }
};
for (const upstream of [child, baselineChild]) {
  upstream?.on("error", onUpstreamError);
  upstream?.on("exit", onUpstreamExit);
}
// Fixed responses and static files are encoded before the server accepts
// requests. The runner primes any remaining assets after readiness.
await serveStatic?.prime(
  [...vendorBootstraps.values()].map((injection) => ({
    injection,
    pathname: baselinePath,
  }))
);
// Readiness polls the plain listener, so it opens only after HTTPS is bound.
if (tlsServer) {
  tlsServer.listen(tlsPort, "127.0.0.1");
  await once(tlsServer, "listening");
  process.stdout.write(`Fixture listening at https://127.0.0.1:${tlsPort}\n`);
}
server.listen(port, "127.0.0.1", () =>
  process.stdout.write(`Fixture listening at http://127.0.0.1:${port}\n`)
);
