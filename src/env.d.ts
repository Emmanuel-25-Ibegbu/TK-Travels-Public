/// <reference types="vite/client" />

// Settings read at build time. On the laptop they come from .env.local;
// on the live site from Cloudflare Pages → Settings → Variables and Secrets.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
