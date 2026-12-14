# TanStack Start fixture

This production fixture uses TanStack Start, TanStack Router, React and the published `@c15t/tanstack-start` adapter, at the versions in the workspace catalog (`pnpm-workspace.yaml`).

The Vite build downloads the Inth backend's policy manifest and serves it to server code as `c15t/generated`. No file is written into the fixture. `src/consent-state.ts` attaches consent middleware only to the consent server function, which resolves each request's cookies and policy from that snapshot with `createConsentStateHandler()`. The index route's loader calls it rather than the root loader the docs show, so the baseline never resolves consent. `ConsentRoot` hydrates that state and sends saves to `https://benchmarks-inth.inth.app`. The public snapshot and script loader provide observable consent behavior. Default banner and dialog animations stay enabled.

The `/baseline` route shares the document and article but imports no c15t component, stylesheet or provider. It has no consent loader or global consent middleware. Both routes share the warm production process and its loaded server modules. The production route manifest loads its page chunk separately from the consent route. This keeps baseline and CMP framework versions and content identical.

Run `pnpm build` in this directory. The matrix serves it as `cookiebench.json` describes, with the fixture server proxying the production Start server; `pnpm cookiebench matrix plan --only with-c15t-tanstack-start --configs <dir>` writes its run configurations.

Local-write and remote-write timing stay unavailable unless the public adapter supplies verifiable timestamps. Reload and returning-visitor probes verify the persisted choice separately.
