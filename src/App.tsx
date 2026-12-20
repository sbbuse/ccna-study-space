import { useEffect, useState } from 'react'
import { Download, Upload, LogOut, Star } from 'lucide-react'
import curriculum from './data/curriculum.json'
import { Store, ProgressMap, Status, guestStore, cloudStore, supabase } from './lib/store'

const blank = { status: 'todo' as Status, note: '', favorite: false, minutes: 0 }
const next: Record<Status, Status> = { todo: 'doing', doing: 'done', done: 'todo' }
const label: Record<Status, string> = { todo: 'Başlanmadı', doing: 'Devam Ediyor', done: 'Tamamlandı' }

const tr = (m: string) =>
  /invalid login/i.test(m) ? 'E-posta veya şifre yanlış.' :
  /already registered/i.test(m) ? 'Bu e-posta zaten kayıtlı. "Zaten hesabım var, giriş yap" ile gir.' :
  /not confirmed/i.test(m) ? 'Bu hesap doğrulama bekliyor. Yönetici doğrulamayı kapatmalı.' :
  /rate limit/i.test(m) ? 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.' :
  /password/i.test(m) ? 'Şifre en az 8 karakter olmalı.' : m

function Gate({ onGuest, onAuth }: { onGuest: () => void; onAuth: (m: 'in' | 'up', e: string, p: string) => Promise<string | null> }) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [msg, setMsg] = useState<string | null>(null); const [mode, setMode] = useState<'in' | 'up' | null>(null); const [busy, setBusy] = useState(false)
  const pick = (m: 'in' | 'up') => { setMode(m); setMsg(null) }
  const submit = async () => { setBusy(true); const r = await onAuth(mode!, email.trim(), pw); setMsg(r ? tr(r) : null); setBusy(false) }
  return (
    <main className="gate">
      <h1>CCNA Study Space 🎀</h1>
      <p>CCNA 200-301 v2.0 çalışmanı takip et. Ücretsiz.</p>
      <button className="btn" onClick={onGuest}>Misafir olarak devam et</button>
      <button className="btn alt" onClick={() => pick('up')} disabled={!supabase}>Ücretsiz hesap oluştur</button>
      <button className="btn alt" onClick={() => pick('in')} disabled={!supabase}>Zaten hesabım var, giriş yap</button>
      {!supabase && <small>Hesap özelliği için Supabase ortam değişkenleri gerekli (.env).</small>}
      {mode && <div className="auth">
        <h2>{mode === 'up' ? 'Hesap oluştur' : 'Giriş yap'}</h2>
        <input type="email" placeholder="E-posta" value={email} onChange={e => setEmail(e.target.value)} />
        <input type="password" placeholder="Şifre (en az 8 karakter)" value={pw} onChange={e => setPw(e.target.value)} />
        <button className="btn" disabled={busy || !email || !pw} onClick={submit}>{mode === 'up' ? 'Hesap oluştur' : 'Giriş yap'}</button>
        {mode === 'up' && <small>E-posta doğrulaması yok. Şifreni unutursan sıfırlanamaz, bir yere not et.</small>}
        {msg && <small role="alert">{msg}</small>}
      </div>}
    </main>)
}

export default function App() {
  const [store, setStore] = useState<Store | null>(null)
  const [prog, setProg] = useState<ProgressMap>({})
  const [q, setQ] = useState('')

  useEffect(() => { // açık oturum varsa buluta bağlan
    supabase?.auth.getSession().then(({ data }) => { if (data.session) setStore(cloudStore(supabase!)) })
  }, [])
  useEffect(() => { store?.load().then(setProg).catch(() => setProg({})) }, [store])

  const auth = async (m: 'in' | 'up', email: string, password: string) => {
    if (!supabase) return 'Supabase yapılandırılmamış.'
    const { data, error } = m === 'up'
      ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL } })
      : await supabase.auth.signInWithPassword({ email, password })
    if (error) return error.message
    if (!data.session) return 'Kayıt alındı ama oturum açılmadı. Supabase\'de "Confirm email" kapalı olmalı; kapalıysa "Zaten hesabım var, giriş yap" ile gir.'
    setStore(cloudStore(supabase)); return null
  }
  if (!store) return <Gate onGuest={() => setStore(guestStore)} onAuth={auth} />

  const get = (c: string) => prog[c] ?? blank
  const update = async (c: string, patch: Partial<typeof blank>) => {
    const p = { ...get(c), ...patch }; setProg({ ...prog, [c]: p }); await store.save(c, p)
  }
  const all = curriculum.flatMap(s => s.topics.map(t => t[0]))
  const done = all.filter(c => get(c).status === 'done').length
  const doing = all.filter(c => get(c).status === 'doing').length

  const exportJson = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'ccna-study-space', v: 1, progress: prog }, null, 2)], { type: 'application/json' }))
    a.download = 'ccna-study-space-yedek.json'; a.click()
  }
  const importJson = async (f: File) => {
    try {
      const j = JSON.parse(await f.text())
      if (j.app !== 'ccna-study-space' || typeof j.progress !== 'object') throw 0
      if (!confirm('Mevcut ilerlemenin üzerine yazılsın mı?')) return
      setProg(j.progress); await store.replaceAll(j.progress)
    } catch { alert('Geçersiz yedek dosyası.') }
  }

  return (
    <div className="app">
      <header>
        <h1>CCNA Study Space 🎀</h1>
        <span>{store.mode === 'cloud' ? 'Hesabın (bulutta saklanır)' : 'Misafir (veriler bu tarayıcıda)'}</span>
        <button className="icon" onClick={exportJson} title="Yedek indir (JSON)"><Download size={18} /></button>
        <label className="icon" title="Yedek yükle (JSON)"><Upload size={18} /><input hidden type="file" accept="application/json" onChange={e => e.target.files?.[0] && importJson(e.target.files[0])} /></label>
        <button className="icon" title="Çıkış" onClick={async () => { await supabase?.auth.signOut(); setStore(null); setProg({}) }}><LogOut size={18} /></button>
      </header>
      <section className="summary">
        <strong>%{Math.round(done / all.length * 100)}</strong> tamamlandı · {done} bitti · {doing} devam ediyor · {all.length - done - doing} başlanmadı
        <div className="bar"><i style={{ width: `${done / all.length * 100}%` }} /></div>
      </section>
      <input className="search" placeholder="Konu ara (kod veya başlık)" value={q} onChange={e => setQ(e.target.value)} />
      {curriculum.map(s => {
        const codes = s.topics.map(t => t[0]); const d = codes.filter(c => get(c).status === 'done').length
        const rows = s.topics.filter(t => (t[0] + t[1]).toLowerCase().includes(q.toLowerCase()))
        if (!rows.length) return null
        return <section key={s.section} className="card">
          <h2>{s.section}.0 {s.name} <small>%{s.weight} sınav ağırlığı</small></h2>
          <div className="bar"><i style={{ width: `${d / codes.length * 100}%` }} /></div>
          {rows.map(([c, t]) => <div key={c} className={`row s-${get(c).status}`} style={{ paddingLeft: (c.split('.').length - 2) * 20 }}>
            <b>{c}</b><span className="tag">OFFICIAL</span><span className="t">{t}</span>
            <button className="icon" onClick={() => update(c, { favorite: !get(c).favorite })} aria-label="Favori"><Star size={16} fill={get(c).favorite ? 'currentColor' : 'none'} /></button>
            <button className="pill" onClick={() => update(c, { status: next[get(c).status] })}>{label[get(c).status]}</button>
            <input placeholder="Not" value={get(c).note} onChange={e => update(c, { note: e.target.value })} />
          </div>)}
        </section>
      })}
    </div>)
}
