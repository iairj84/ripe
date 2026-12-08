/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Recipe reader endpoint, documented in src/lib/config.ts. */
  readonly VITE_IMPORT_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
