# Running on Cloudflare Workers

Production is meant to run on Cloudflare (OpenNext adapter, Hyperdrive for Postgres). The dev deploy is on Vercel. This
page records what was tested on 29 Dec 2026 in the real Workers runtime (`wrangler dev --local`, compatibility date
2026-12-01, flag `nodejs_compat`) so the Cloudflare build does not start from guesses. Nothing here has run on a deployed
Worker yet: do a trial deploy before relying on it.

## Verified in the Workers runtime
| Piece | Result |
| --- | --- |
| `node:dns/promises` `resolve4` / `resolve6` | Works (DNS over HTTPS). `smtp-transport.ts` can stay as it is. |
| nodemailer import, SMTP on **port 587** (STARTTLS) | Works end to end: connection, TLS upgrade, AUTH reached (a fake login was rejected with the normal 535). |
| `@react-pdf/renderer` with the embedded logo, bold font, fixed footer | Works, **only with the two changes below**. Bundle for PDF + mail + React: 2.9 MiB raw, 744 KiB gzipped (limit: 10 MiB gzipped on the paid plan). |
| `node:crypto` (`randomUUID`, `randomInt`, `timingSafeEqual`, AES-GCM) | Part of `nodejs_compat`; not exercised individually. |

## Needs a change or a decision
1. **SMTP port 465 fails.** The Workers runtime checks the server certificate against the address it connected to and
   ignores nodemailer's `servername`. `smtp-transport.ts` connects to a pre-resolved IP (DNS-rebinding guard), so
   implicit TLS fails. Use **587** on Cloudflare. If 465 must work there, connect by host name when running on Workers
   (Workers cannot reach private ranges anyway) and test it on a real Worker.
2. **react-pdf needs a bundler alias for yoga.** Its layout engine compiles WebAssembly at run time, which Workers
   forbids ("Wasm code generation disallowed by embedder"). Give it a precompiled module instead: alias
   `yoga-layout/load` to the shim below, and import the `.wasm` as a `CompiledWasm` module. Extract the file once with the
   snippet below (72 KB).
3. **PDF call.** `renderToBuffer` is Node-only; the code now uses `pdf(...).toBlob()`, which works on both.
4. **Prisma.** On Workers a database socket cannot be reused by another request, so create the client per request (adapter
   `@prisma/adapter-pg` with the Hyperdrive connection string from the binding), not once at module level as `src/lib/prisma.ts`
   does today. The generator also needs `runtime = "workerd"` (alias of `cloudflare`) for the Workers build. Both are Cloudflare
   build work, not done yet. Prisma's guide: https://www.prisma.io/docs/guides/v7/deployment/cloudflare-workers
5. **Password hashing uses CPU.** bcrypt at cost 12 takes a few hundred milliseconds of CPU in JavaScript. The free Workers
   plan allows 10 ms of CPU per request, so production needs the **Workers Paid plan** (30 s default) or sign-in will fail
   with error 1102.
6. **Daily job.** Cloudflare does not read `vercel.json`. Add a Cron Trigger (`0 5 * * *`). OpenNext's worker has no
   `scheduled` handler, so wrap it in a small custom worker entry whose `scheduled` calls the app's own
   `/api/cron/billing` with `Authorization: Bearer <CRON_SECRET>`.
7. **Environment.** Set secrets with `wrangler secret put` (`DATABASE_URL` is replaced by the Hyperdrive binding,
   `AUTH_SECRET`, `CRON_SECRET`, `SMTP_SETTINGS_ENCRYPTION_KEY`, `APP_URL` as the real `https://` address). Keep the flag
   `nodejs_compat_populate_process_env` on so `process.env` works.
8. **Cache Components / PPR** are listed as supported (experimental) by Cloudflare's OpenNext docs. Confirm on the trial deploy.

## Shim and wasm extraction (verified)
`yoga-shim.mjs`:
```js
import yogaWasm from "./yoga.wasm";
import loadYogaImpl from "./node_modules/yoga-layout/dist/binaries/yoga-wasm-base64-esm.js";
import wrapAssembly from "./node_modules/yoga-layout/dist/src/wrapAssembly.js";
export * from "./node_modules/yoga-layout/dist/src/generated/YGEnums.js";
export async function loadYoga() {
  const impl = await loadYogaImpl({
    instantiateWasm(imports, done) {
      WebAssembly.instantiate(yogaWasm, imports).then((instance) => done(instance));
      return {};
    },
  });
  return wrapAssembly(impl);
}
```
`wrangler.jsonc` additions: `"alias": { "yoga-layout/load": "./yoga-shim.mjs" }` and
`"rules": [{ "type": "CompiledWasm", "globs": ["**/*.wasm"], "fallthrough": true }]`.

Extract `yoga.wasm` from the package (it is embedded as base64):
```python
import re, base64
s = open("node_modules/yoga-layout/dist/binaries/yoga-wasm-base64-esm.js").read()
open("yoga.wasm", "wb").write(base64.b64decode(re.search(r"base64,([A-Za-z0-9+/=]+)", s).group(1)))
```
Redo this when `yoga-layout` is upgraded.
