# DevBoard web

React + TypeScript client. Setup, architecture and deployment are in the
[root README](../README.md).

```bash
npm run dev          # http://localhost:5173, talks to the API on :4000
npm test             # Vitest
npm run build        # typecheck + production bundle
```

`VITE_*` values are baked into the bundle at build time:

| Variable          | Dev (`.env.development`)                 | Production (Vercel)                                    |
| ----------------- | ---------------------------------------- | ------------------------------------------------------ |
| `VITE_API_URL`    | `http://localhost:4000`                  | `/` — same origin, Vercel proxies `/api` to the API    |
| `VITE_SOCKET_URL` | not needed, falls back to `VITE_API_URL` | the API's own URL: the proxy does not carry WebSockets |

A build without them renders "DevBoard cannot start" with the reason, instead of calling
the wrong host. To try a production build against the local API:
`npm run build:local && npm run preview`.
