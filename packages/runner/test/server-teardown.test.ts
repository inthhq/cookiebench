import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { Effect } from "effect";
import { expect, test, vi } from "vitest";

import { productionServer } from "../src/lifecycle.ts";
import { referenceFixture } from "../src/reference.ts";
import { workspaceRoot } from "../src/workspace.ts";

// Like next-server under pnpm: a descendant in its own process group that
// inherits the server's output pipes.
const server = `
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
const [pidFile, port] = process.argv.slice(2);
const descendant = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
  detached: true,
  stdio: ["ignore", "inherit", "inherit"],
});
writeFileSync(pidFile, String(descendant.pid));
createServer((_, response) => response.end("ok")).listen(Number(port), "127.0.0.1");
`;

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address() as AddressInfo;
  probe.close();
  return port;
}
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test.skipIf(process.platform === "win32")(
  "closing the server scope stops descendants in other process groups",
  async () => {
    const directory = await mkdtemp(
      path.join(tmpdir(), "cookiebench-teardown-")
    );
    const pidFile = path.join(directory, "descendant.pid");
    const script = path.join(directory, "server.mjs");
    const port = await freePort();
    await writeFile(script, server);
    let pid: number | undefined;
    try {
      await Effect.runPromise(
        Effect.scoped(
          productionServer({
            ...referenceFixture(),
            server: {
              cwd: directory,
              readinessTimeoutMs: 5000,
              readinessUrl: `http://127.0.0.1:${port}/`,
              start: {
                args: [script, pidFile, String(port)],
                command: process.execPath,
              },
            },
          })
        )
      );
      pid = Number(await readFile(pidFile, "utf-8"));
      const descendant = pid;
      await vi.waitFor(() => expect(alive(descendant)).toBe(false), {
        timeout: 2000,
      });
    } finally {
      if (pid && alive(pid)) {
        process.kill(pid, "SIGKILL");
      }
      await rm(directory, { force: true, recursive: true });
    }
  }
);

test("a fixture's build timeout bounds its production build", async () => {
  const started = performance.now();
  const outcome = await Effect.runPromise(
    Effect.scoped(
      productionServer({
        ...referenceFixture(),
        server: {
          build: {
            args: ["-e", "setTimeout(() => {}, 30_000)"],
            command: process.execPath,
            timeoutMs: 300,
          },
          cwd: ".",
          readinessTimeoutMs: 5000,
          readinessUrl: "http://127.0.0.1:9/",
          start: { args: ["-e", ""], command: process.execPath },
        },
      })
    ).pipe(Effect.flip)
  );
  expect(outcome).toMatchObject({
    code: "fixture-build",
    message: "Production build exceeded 0.3 seconds",
  });
  expect(performance.now() - started).toBeLessThan(5000);
});

test("a relative server cwd resolves against the workspace root, not the process cwd", async () => {
  const port = await freePort();
  const reportsCwd = `require("node:http").createServer((_, response) => response.end(process.cwd())).listen(${port}, "127.0.0.1")`;
  const previous = process.cwd();
  process.chdir(path.dirname(workspaceRoot()));
  try {
    const cwd = await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* relativeServer() {
          yield* productionServer({
            ...referenceFixture(),
            server: {
              cwd: "packages/runner",
              readinessTimeoutMs: 5000,
              readinessUrl: `http://127.0.0.1:${port}/`,
              start: { args: ["-e", reportsCwd], command: process.execPath },
            },
          });
          return yield* Effect.promise(async () => {
            const response = await fetch(`http://127.0.0.1:${port}/`);
            return response.text();
          });
        })
      )
    );
    expect(cwd).toBe(path.join(workspaceRoot(), "packages/runner"));
  } finally {
    process.chdir(previous);
  }
});
