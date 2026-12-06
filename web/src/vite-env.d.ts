/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Optional on purpose: a missing value is a real possibility (forgotten in a
  // deploy config), so it is typed as such and validated in config.ts.
  readonly VITE_API_URL?: string;
  readonly VITE_SOCKET_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
