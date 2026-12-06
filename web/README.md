# DevBoard web

React + TypeScript client. Setup, architecture and deployment are in the
[root README](../README.md).

```bash
npm run dev          # http://localhost:5173, talks to the API on :4000
npm test             # Vitest
npm run build        # typecheck + production bundle
```

`VITE_API_URL` is baked into the bundle at build time:

| Where      | Value                                          | Why                                                        |
| ---------- | ---------------------------------------------- | ---------------------------------------------------------- |
| Dev        | `http://localhost:4000` (`.env.development`)   | Vite and the API are separate processes on different ports |
| Production | `/` (set in the [`Dockerfile`](../Dockerfile)) | the API serves this bundle, so everything is same-origin   |

The socket connects to the same place: the API URL in dev, the page's own origin in
production. A build without `VITE_API_URL` renders "DevBoard cannot start" with the reason,
instead of calling the wrong host.
