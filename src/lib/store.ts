import { createClient, SupabaseClient } from '@supabase/supabase-js'
export type Status = 'todo' | 'doing' | 'done'
export interface Progress { status: Status; note: string; favorite: boolean; minutes: number }
export type ProgressMap = Record<string, Progress>
export interface Store { mode: 'guest' | 'cloud'; load(): Promise<ProgressMap>; save(code: string, p: Progress): Promise<void>; replaceAll(m: ProgressMap): Promise<void> }

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

const LS = 'ccna-study-space:v1'
// Misafir: veriler yalnızca bu tarayıcıda (ilk sürümde localStorage; IndexedDB'ye geçiş bu arayüz arkasında yapılabilir).
export const guestStore: Store = {
  mode: 'guest',
  async load() { try { return JSON.parse(localStorage.getItem(LS) || '{}') } catch { return {} } },
  async save(code, p) { const m = await this.load(); m[code] = p; localStorage.setItem(LS, JSON.stringify(m)) },
  async replaceAll(m) { localStorage.setItem(LS, JSON.stringify(m)) },
}

// Bulut: RLS user_id'yi zorunlu kılar; istemci yalnızca anon anahtar kullanır.
export const cloudStore = (sb: SupabaseClient): Store => ({
  mode: 'cloud',
  async load() {
    const { data, error } = await sb.from('topic_progress').select('topic_code,status,note,favorite,minutes')
    if (error) throw error
    return Object.fromEntries((data ?? []).map(r => [r.topic_code, { status: r.status, note: r.note, favorite: r.favorite, minutes: r.minutes }]))
  },
  async save(code, p) {
    const { error } = await sb.from('topic_progress').upsert({ topic_code: code, ...p, updated_at: new Date().toISOString() })
    if (error) throw error
  },
  async replaceAll(m) { for (const [c, p] of Object.entries(m)) await this.save(c, p) },
})
