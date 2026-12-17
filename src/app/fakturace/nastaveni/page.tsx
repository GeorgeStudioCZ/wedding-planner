"use client"

import { useCallback, useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import AppShell from "@/components/AppShell"
import { ibanZUctu } from "@/lib/iban"
import FakturaceSeznamy from "@/components/FakturaceSeznamy"

// ── Typy ──────────────────────────────────────────────────────────────────────
type Projekt = {
  id: number; kod: string; nazev: string
  email: string | null; web: string | null
  ucet: string | null; iban: string | null; swift: string | null
  logo_path: string | null; splatnost_dni: number; poradi: number; aktivni: boolean
}
// Společné údaje vystavovatele — jeden řádek pro všechny projekty
type Vystavovatel = {
  id: number; obchodni_jmeno: string | null; ico: string | null; dic: string | null
  ulice: string | null; mesto: string | null; psc: string | null; telefon: string | null
  razitko_path: string | null; text_dph: string; paticka: string | null
}
type Rada = { id: number; projekt_id: number; typ: "faktura" | "zaloha" | "nabidka" | "dobropis"; nazev: string; prefix: string; delka_cisla: number; aktivni: boolean }
type Pocitadlo = { rada_id: number; obdobi: string; posledni: number }

const TYP_LABEL: Record<Rada["typ"], string> = { faktura: "Vystavená faktura", zaloha: "Zálohová faktura", nabidka: "Cenová nabídka", dobropis: "Dobropis" }

const lbl: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 600, color: "var(--muted)", marginBottom: 5 }
const inp: React.CSSProperties = {
  width: "100%", padding: "8px 11px", borderRadius: 9, boxSizing: "border-box",
  border: "1.5px solid #e5e7eb", fontSize: 14, color: "var(--ink)", outline: "none", background: "white",
}
const btn: React.CSSProperties = {
  padding: "8px 14px", borderRadius: 9, border: "1px solid var(--line)", background: "var(--surface)",
  color: "var(--ink)", fontSize: 13, fontWeight: 600, cursor: "pointer",
}
const btnPrimary: React.CSSProperties = { ...btn, background: "var(--ink)", color: "white", border: "1px solid var(--ink)" }

function obdobiDnes() {
  const d = new Date()
  return String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0")
}

function Pole({ label, children, span }: { label: string; children: React.ReactNode; span?: number }) {
  return <div style={{ gridColumn: span ? `span ${span}` : undefined }}><label style={lbl}>{label}</label>{children}</div>
}

// ── Nahrání loga / razítka ────────────────────────────────────────────────────
function Obrazek({ titulek, kod, path, onZmena }: { titulek: string; kod: string; path: string | null; onZmena: (p: string | null) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [chyba, setChyba] = useState<string | null>(null)

  useEffect(() => {
    let zrusit = false
    if (!path) return
    supabase.storage.from("fakt-assets").createSignedUrl(path, 3600).then(({ data }) => { if (!zrusit) setUrl(data?.signedUrl ?? null) })
    return () => { zrusit = true }
  }, [path])

  async function nahraj(file: File) {
    setBusy(true); setChyba(null)
    const ext = (file.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "")
    const cil = `${kod}/${titulek.toLowerCase()}-${Date.now()}.${ext}`
    const { error } = await supabase.storage.from("fakt-assets").upload(cil, file, { upsert: false, contentType: file.type })
    setBusy(false)
    if (error) { setChyba(error.message); return }
    onZmena(cil)
  }

  return (
    <div>
      <label style={lbl}>{titulek}</label>
      <div style={{ border: "1.5px dashed #d1d5db", borderRadius: 10, height: 96, display: "flex", alignItems: "center", justifyContent: "center", background: "#fafafa", overflow: "hidden" }}>
        {path && url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={url} alt={titulek} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
          : <span style={{ fontSize: 12, color: "var(--muted)" }}>{path ? "Načítám…" : "Nenahráno"}</span>}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 6, alignItems: "center" }}>
        <label style={{ ...btn, padding: "5px 10px", fontSize: 12 }}>
          {busy ? "Nahrávám…" : path ? "Nahradit" : "Nahrát"}
          <input type="file" accept="image/png,image/jpeg" style={{ display: "none" }} disabled={busy}
            onChange={e => { const f = e.target.files?.[0]; if (f) nahraj(f); e.target.value = "" }} />
        </label>
        {path && <button type="button" onClick={() => onZmena(null)} style={{ ...btn, padding: "5px 10px", fontSize: 12, color: "#b91c1c" }}>Odebrat</button>}
      </div>
      {chyba && <div style={{ fontSize: 12, color: "#b91c1c", marginTop: 4 }}>{chyba}</div>}
    </div>
  )
}

// ── Řádek číselné řady ────────────────────────────────────────────────────────
function RadaRadek({ rada, pocitadla, onChanged }: { rada: Rada; pocitadla: Pocitadlo[]; onChanged: () => void }) {
  const [prefix, setPrefix] = useState(rada.prefix)
  const [obdobi, setObdobi] = useState(obdobiDnes())
  const aktualni = pocitadla.find(p => p.rada_id === rada.id && p.obdobi === obdobi)?.posledni ?? 0
  const [editace, setEditace] = useState<string | null>(null)
  const posledni = editace ?? String(aktualni)
  const setPosledni = (v: string) => setEditace(v)
  const [msg, setMsg] = useState<string | null>(null)

  const dalsi = `${prefix}-${obdobi}/${String((parseInt(posledni, 10) || 0) + 1).padStart(rada.delka_cisla, "0")}`

  async function uloz() {
    setMsg(null)
    if (!/^\d{4}$/.test(obdobi)) { setMsg("Období musí být RRMM, např. 2611"); return }
    const n = parseInt(posledni, 10)
    if (isNaN(n) || n < 0) { setMsg("Číslo musí být 0 nebo větší"); return }
    if (prefix.trim() !== rada.prefix) {
      const { error } = await supabase.from("fakt_rady").update({ prefix: prefix.trim() }).eq("id", rada.id)
      if (error) { setMsg(error.message.includes("unique") ? "Tento prefix už používá jiná řada" : error.message); return }
    }
    const { error } = await supabase.from("fakt_pocitadla").upsert({ rada_id: rada.id, obdobi, posledni: n })
    if (error) { setMsg(error.message); return }
    setMsg("Uloženo"); setEditace(null); onChanged()
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(150px,1.2fr) 90px 80px 110px minmax(160px,1fr) auto", gap: 10, alignItems: "end", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
      <div><div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{TYP_LABEL[rada.typ]}</div><div style={{ fontSize: 11.5, color: "var(--muted)" }}>{rada.nazev}</div></div>
      <Pole label="Prefix"><input style={inp} value={prefix} onChange={e => setPrefix(e.target.value)} /></Pole>
      <Pole label="Období"><input style={inp} value={obdobi} onChange={e => { setObdobi(e.target.value); setEditace(null) }} maxLength={4} /></Pole>
      <Pole label="Poslední použité"><input style={inp} inputMode="numeric" value={posledni} onChange={e => setPosledni(e.target.value)} /></Pole>
      <div><label style={lbl}>Další číslo bude</label><div style={{ fontFamily: "var(--font-mono)", fontSize: 14, padding: "8px 0", color: "var(--ink)" }}>{dalsi}</div></div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3 }}>
        <button type="button" onClick={uloz} style={btn}>Uložit</button>
        {msg && <span style={{ fontSize: 11.5, color: msg === "Uloženo" ? "#166534" : "#b91c1c" }}>{msg}</span>}
      </div>
    </div>
  )
}

// ── Společný vystavovatel ─────────────────────────────────────────────────────
function VystavovatelKarta({ data, onChanged }: { data: Vystavovatel; onChanged: () => void }) {
  const [f, setF] = useState<Vystavovatel>(data)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [aresBusy, setAresBusy] = useState(false)

  const set = <K extends keyof Vystavovatel>(k: K, v: Vystavovatel[K]) => setF(p => ({ ...p, [k]: v }))
  const txt = (k: keyof Vystavovatel) => ({ style: inp, value: (f[k] as string | null) ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value as never) })

  async function ares() {
    const ico = (f.ico ?? "").replace(/\s+/g, "")
    if (!ico) { setMsg({ ok: false, text: "Nejdřív vyplň IČO" }); return }
    setAresBusy(true); setMsg(null)
    try {
      const j = await (await fetch(`/api/ares?ico=${encodeURIComponent(ico)}`)).json()
      if (!j.ok) { setMsg({ ok: false, text: j.error ?? "Načtení se nepovedlo" }); return }
      setF(p => ({ ...p, ico: j.ico, obchodni_jmeno: j.firma || p.obchodni_jmeno, dic: j.dic || p.dic, ulice: j.ulice || p.ulice, mesto: j.mesto || p.mesto, psc: j.psc || p.psc }))
      setMsg({ ok: true, text: `Načteno z ARES: ${j.firma} — zkontroluj a ulož` })
    } catch { setMsg({ ok: false, text: "Chyba spojení s ARES" }) } finally { setAresBusy(false) }
  }

  async function uloz() {
    setMsg(null)
    const { id, ...zbytek } = f
    const { error } = await supabase.from("fakt_vystavovatel").update(zbytek).eq("id", id)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setMsg({ ok: true, text: "Uloženo" }); onChanged()
  }

  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 14, background: "var(--surface)", padding: "16px 18px", marginBottom: 20 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", margin: 0 }}>Vystavovatel</h2>
      <p style={{ fontSize: 12, color: "var(--muted)", margin: "3px 0 12px" }}>Společné údaje pro všechny projekty. Projeví se na nově vystavených dokladech.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
        <Pole label="Obchodní jméno"><input {...txt("obchodni_jmeno")} /></Pole>
        <Pole label="IČO">
          <div style={{ display: "flex", gap: 6 }}>
            <input {...txt("ico")} />
            <button type="button" onClick={ares} disabled={aresBusy} style={{ ...btn, whiteSpace: "nowrap", padding: "6px 10px", fontSize: 12 }}>{aresBusy ? "…" : "ARES"}</button>
          </div>
        </Pole>
        <Pole label="DIČ (nevyplňuj u neplátce)"><input {...txt("dic")} /></Pole>
        <Pole label="Ulice a č. p."><input {...txt("ulice")} /></Pole>
        <Pole label="Město"><input {...txt("mesto")} /></Pole>
        <Pole label="PSČ"><input {...txt("psc")} /></Pole>
        <Pole label="Telefon"><input {...txt("telefon")} /></Pole>
        <Pole label="Text o DPH"><input {...txt("text_dph")} /></Pole>
        <Pole label="Zápis v živnostenském rejstříku"><input {...txt("paticka")} /></Pole>
      </div>
      <div style={{ maxWidth: 260, marginTop: 12 }}>
        <Obrazek titulek="Razítko" kod="spolecne" path={f.razitko_path} onZmena={p => set("razitko_path", p)} />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 14 }}>
        <button type="button" onClick={uloz} style={btnPrimary}>Uložit vystavovatele</button>
        {msg && <span style={{ fontSize: 12.5, color: msg.ok ? "#166534" : "#b91c1c" }}>{msg.text}</span>}
      </div>
    </div>
  )
}

// ── Karta projektu ────────────────────────────────────────────────────────────
function ProjektKarta({ projekt, rady, pocitadla, otevrene, onToggle, onChanged }: {
  projekt: Projekt; rady: Rada[]; pocitadla: Pocitadlo[]; otevrene: boolean; onToggle: () => void; onChanged: () => void
}) {
  const [f, setF] = useState<Projekt>(projekt)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const set = <K extends keyof Projekt>(k: K, v: Projekt[K]) => setF(p => ({ ...p, [k]: v }))
  const txt = (k: keyof Projekt) => ({ style: inp, value: (f[k] as string | null) ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value as never) })
  const vypocteny = f.ucet ? ibanZUctu(f.ucet) : null

  async function uloz() {
    setMsg(null)
    if (f.ucet && !vypocteny) { setMsg({ ok: false, text: "Číslo účtu musí být ve tvaru 123456789/0600" }); return }
    const { id, kod: _kod, ...zbytek } = f // eslint-disable-line @typescript-eslint/no-unused-vars
    const { error } = await supabase.from("fakt_projekty").update({
      ...zbytek, iban: vypocteny ?? f.iban, splatnost_dni: Number(f.splatnost_dni) || 7,
    }).eq("id", id)
    if (error) { setMsg({ ok: false, text: error.message }); return }
    setMsg({ ok: true, text: "Uloženo" }); onChanged()
  }

  const kompletni = !!(f.ucet && f.logo_path)

  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 14, background: "var(--surface)", overflow: "hidden" }}>
      <button type="button" onClick={onToggle} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "none", border: "none", cursor: "pointer", textAlign: "left" }}>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, fontWeight: 700, padding: "3px 9px", borderRadius: 7, background: "var(--ink)", color: "white" }}>{projekt.kod}</span>
        <span style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)" }}>{projekt.nazev}</span>
        <span style={{ fontSize: 12, color: "var(--muted)" }}>{projekt.ucet ?? "bez účtu"}</span>
        <span style={{ marginLeft: "auto", fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 99, background: kompletni ? "#dcfce7" : "#fef3c7", color: kompletni ? "#166534" : "#92400e" }}>
          {kompletni ? "Připraveno" : "Doplnit údaje"}
        </span>
        <span style={{ color: "var(--muted)" }}>{otevrene ? "▲" : "▼"}</span>
      </button>

      {otevrene && (
        <div style={{ padding: "4px 18px 18px", borderTop: "1px solid var(--line)" }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, margin: "14px 0 10px", color: "var(--ink)" }}>Projekt</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
            <Pole label="Název projektu (na faktuře u účtu)"><input {...txt("nazev")} /></Pole>
            <Pole label="E-mail"><input {...txt("email")} /></Pole>
            <Pole label="Web"><input {...txt("web")} /></Pole>
          </div>

          <h3 style={{ fontSize: 13, fontWeight: 700, margin: "18px 0 10px", color: "var(--ink)" }}>Platba</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
            <Pole label="Číslo účtu"><input {...txt("ucet")} placeholder="286080252/0600" /></Pole>
            <Pole label="IBAN (dopočítá se z čísla účtu)"><input style={{ ...inp, background: "#f9fafb" }} readOnly value={vypocteny ?? f.iban ?? ""} /></Pole>
            <Pole label="SWIFT / BIC"><input {...txt("swift")} /></Pole>
            <Pole label="Výchozí splatnost (dní)"><input style={inp} inputMode="numeric" value={f.splatnost_dni} onChange={e => set("splatnost_dni", e.target.value as never)} /></Pole>
          </div>

          <h3 style={{ fontSize: 13, fontWeight: 700, margin: "18px 0 10px", color: "var(--ink)" }}>Logo projektu</h3>
          <div style={{ maxWidth: 260 }}>
            <Obrazek titulek="Logo" kod={f.kod} path={f.logo_path} onZmena={p => set("logo_path", p)} />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 16 }}>
            <button type="button" onClick={uloz} style={btnPrimary}>Uložit projekt</button>
            {msg && <span style={{ fontSize: 12.5, color: msg.ok ? "#166534" : "#b91c1c" }}>{msg.text}</span>}
          </div>

          <h3 style={{ fontSize: 13, fontWeight: 700, margin: "22px 0 4px", color: "var(--ink)" }}>Číselné řady</h3>
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 4px" }}>
            Řada se čísluje každý měsíc od 1 ve tvaru PREFIX-RRMM/CCCC. „Poslední použité“ nastav podle faktur, které už existují, aby číslování navázalo.
          </p>
          {rady.map(r => <RadaRadek key={r.id} rada={r} pocitadla={pocitadla} onChanged={onChanged} />)}
        </div>
      )}
    </div>
  )
}

// ── Stránka ───────────────────────────────────────────────────────────────────
function NastaveniInner() {
  const [vystavovatel, setVystavovatel] = useState<Vystavovatel | null>(null)
  const [projekty, setProjekty] = useState<Projekt[]>([])
  const [rady, setRady] = useState<Rada[]>([])
  const [pocitadla, setPocitadla] = useState<Pocitadlo[]>([])
  const [loading, setLoading] = useState(true)
  const [chyba, setChyba] = useState<string | null>(null)
  const [otevrene, setOtevrene] = useState<number | null>(null)

  const nacti = useCallback(async () => {
    const [p, r, c, v] = await Promise.all([
      supabase.from("fakt_projekty").select("*").order("poradi").order("id"),
      supabase.from("fakt_rady").select("*").order("id"),
      supabase.from("fakt_pocitadla").select("*"),
      supabase.from("fakt_vystavovatel").select("*").eq("id", 1).single(),
    ])
    setVystavovatel(v.data as Vystavovatel | null)
    const e = p.error ?? r.error ?? c.error ?? v.error
    if (e) setChyba(e.message)
    setProjekty((p.data ?? []) as Projekt[]); setRady((r.data ?? []) as Rada[]); setPocitadla((c.data ?? []) as Pocitadlo[])
    setLoading(false)
  }, [])
  useEffect(() => { nacti() }, [nacti])

  async function pridejProjekt() {
    const kod = (prompt("Zkratka projektu (např. GS) – bude prefixem čísel faktur:") ?? "").trim().toUpperCase()
    if (!kod) return
    if (!/^[A-Z0-9]{1,6}$/.test(kod)) { alert("Zkratka smí mít 1 až 6 písmen nebo číslic."); return }
    const nazev = (prompt("Název projektu:", kod) ?? kod).trim() || kod
    const { data, error } = await supabase.from("fakt_projekty").insert({ kod, nazev, poradi: projekty.length + 1 }).select().single()
    if (error || !data) { alert(error?.message ?? "Nepodařilo se vytvořit projekt"); return }
    const typy = [["faktura", "Vystavená faktura", ""], ["zaloha", "Zálohová faktura", "Z"], ["nabidka", "Cenová nabídka", "N"]]
    const { error: e2 } = await supabase.from("fakt_rady").insert(typy.map(([typ, n, p]) => ({ projekt_id: data.id, typ, nazev: `${kod} - ${n}`, prefix: kod + p })))
    if (e2) alert("Projekt vznikl, ale řady se nepodařilo založit (prefix už existuje?): " + e2.message)
    await nacti(); setOtevrene(data.id)
  }

  return (
    <AppShell module="fak">
      <div style={{ padding: "24px 24px 48px" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--ink)", margin: 0 }}>Nastavení fakturace</h1>
            <p style={{ fontSize: 13, color: "var(--muted)", margin: "4px 0 0" }}>Společný vystavovatel a u projektů účty, loga a číselné řady</p>
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button type="button" onClick={pridejProjekt} style={btnPrimary}>+ Přidat projekt</button>
          </div>
        </div>

        {chyba && <div style={{ marginBottom: 12, padding: "9px 14px", borderRadius: 10, background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", fontSize: 13 }}>⚠ {chyba}</div>}
        {loading ? <span style={{ color: "var(--muted)", fontSize: 14 }}>Načítám…</span> : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {vystavovatel && <VystavovatelKarta data={vystavovatel} onChanged={nacti} />}
            <FakturaceSeznamy />
            <h2 style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", margin: 0 }}>Projekty</h2>
            {projekty.map(p => (
              <ProjektKarta key={p.id} projekt={p} rady={rady.filter(r => r.projekt_id === p.id)} pocitadla={pocitadla}
                otevrene={otevrene === p.id} onToggle={() => setOtevrene(otevrene === p.id ? null : p.id)} onChanged={nacti} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}

export default function NastaveniFakturacePage() {
  return <NastaveniInner />
}
