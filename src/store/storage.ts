import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { migrate, type PronAttempt, type ProgressState } from './state';

/**
 * Persistence is behind an adapter so the app works offline (localStorage) and
 * can sync to Supabase when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are set.
 * The anon key is public by design – row-level security (supabase/schema.sql)
 * restricts every row to its owner.
 */
export interface StorageAdapter {
  readonly kind: 'local' | 'supabase';
  load(): Promise<ProgressState | null>;
  save(s: ProgressState): Promise<void>;
  logAttempt?(a: PronAttempt): Promise<void>;
}

const LS_KEY = 'taayd.progress.v1';

export class LocalAdapter implements StorageAdapter {
  readonly kind = 'local' as const;
  async load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? migrate(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }
  async save(s: ProgressState) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch { /* quota – ignore */ }
  }
}

export class SupabaseAdapter implements StorageAdapter {
  readonly kind = 'supabase' as const;
  constructor(private sb: SupabaseClient, private userId: string, private local = new LocalAdapter()) {}
  async load() {
    const { data, error } = await this.sb.from('progress').select('state').eq('user_id', this.userId).maybeSingle();
    if (error || !data) return this.local.load();
    return migrate(data.state);
  }
  async save(s: ProgressState) {
    await this.local.save(s);
    await this.sb.from('progress').upsert({ user_id: this.userId, state: s, updated_at: new Date().toISOString() });
  }
  async logAttempt(a: PronAttempt) {
    await this.sb.from('pronunciation_attempts').insert({
      user_id: this.userId, entry_id: a.entryId, score: a.score, text_score: a.textScore ?? null,
      acoustic_score: a.acousticScore ?? null, transcript: a.transcript ?? null, method: a.method, created_at: new Date(a.ts).toISOString(),
    });
  }
}

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) return null;
  client ??= createClient(url, key);
  return client;
}

export async function pickAdapter(): Promise<StorageAdapter> {
  const sb = supabase();
  if (!sb) return new LocalAdapter();
  const { data } = await sb.auth.getSession();
  const uid = data.session?.user.id;
  return uid ? new SupabaseAdapter(sb, uid) : new LocalAdapter();
}
