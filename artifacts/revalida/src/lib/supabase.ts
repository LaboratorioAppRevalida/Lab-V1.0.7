import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anon) {
  // We log instead of throwing so the UI still mounts in dev with hot reload.
  // Calls to supabase will fail explicitly with a friendly toast in services.
  // eslint-disable-next-line no-console
  console.error(
    "[supabase] Variáveis VITE_SUPABASE_URL e/ou VITE_SUPABASE_ANON_KEY ausentes.",
  );
}

export const supabase = createClient(url || "https://placeholder.supabase.co", anon || "placeholder", {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: "revalida.supabase.auth",
  },
});

export const isSupabaseConfigured = !!url && !!anon;
