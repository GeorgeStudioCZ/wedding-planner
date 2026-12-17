"use client"

import { useState } from "react"
import { supabase } from "@/lib/supabase"
import VyberOdberatele from "@/components/VyberOdberatele"

export type Zakaznik = { id: number; jmeno: string; prijmeni: string; firma: string | null; ico: string | null; dic: string | null; ulice: string | null; mesto: string | null; psc: string | null; email: string | null }
export type Odberatel = { jmeno: string; ico: string; dic: string; ulice: string; mesto: string; psc: string; email: string }
export const PRAZDNY_ODBERATEL: Odberatel = { jmeno: "", ico: "", dic: "", ulice: "", mesto: "", psc: "", email: "" }

export const zakLabel = (z: Zakaznik) => z.firma?.trim() || `${z.jmeno} ${z.prijmeni}`.trim()
const zakOdberatel = (z: Zakaznik): Odberatel => ({ jmeno: zakLabel(z), ico: z.ico ?? "", dic: z.dic ?? "", ulice: z.ulice ?? "", mesto: z.mesto ?? "", psc: z.psc ?? "", email: z.email ?? "" })

// Štítek zákazníka podle projektu dokladu, ať se objeví i v příslušném modulu
const STITEK: Record<string, string> = { GS: "Studio", SNA: "Půjčovna", SV: "Svatby" }
const PRAZDNY_NOVY = { ico: "", firma: "", dic: "", jmeno: "", prijmeni: "", ulice: "", mesto: "", psc: "", email: "", telefon: "" }

const lbl: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 600, color: "var(--muted)", marginBottom: 5 }
const btn: React.CSSProperties = { padding: "8px 13px", borderRadius: 9, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)", fontSize: 13, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }
const mrizka: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 12 }

function Pole({ label, sirka, children }: { label: string; sirka: number; children: React.ReactNode }) {
  return <div style={{ gridColumn: `span ${sirka}` }}><label style={lbl}>{label}</label>{children}</div>
}

async function nactiAres(ico: string) {
  const cisla = ico.replace(/\s+/g, "")
  if (!cisla) return { chyba: "Nejdřív vyplň IČO" }
  try {
    const j = await (await fetch(`/api/ares?ico=${encodeURIComponent(cisla)}`)).json()
    return j.ok ? { data: j as { ico: string; firma: string; dic: string; ulice: string; mesto: string; psc: string } } : { chyba: String(j.error ?? "Načtení se nepovedlo") }
  } catch { return { chyba: "Chyba spojení s ARES" } }
}

export default function OdberatelKarta({ zakaznici, zakaznikId, odb, projektKod, inp, onZmena, onVyber, onNovy }: {
  zakaznici: Zakaznik[]; zakaznikId: number | null; odb: Odberatel; projektKod?: string; inp: React.CSSProperties
  onZmena: (o: Odberatel) => void
  onVyber: (id: number | null, o: Odberatel) => void
  onNovy: (z: Zakaznik) => void
}) {
  const [rezim, setRezim] = useState<"nic" | "novy" | "uprava">("nic")
  const [novy, setNovy] = useState(PRAZDNY_NOVY)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const pole = (k: keyof typeof PRAZDNY_NOVY) => ({ style: inp, value: novy[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setNovy(n => ({ ...n, [k]: e.target.value })) })
  const upr = (k: keyof Odberatel) => ({ style: inp, value: odb[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => onZmena({ ...odb, [k]: e.target.value }) })

  function zacniNovy() { setRezim("novy"); setNovy(PRAZDNY_NOVY); setMsg(null); onVyber(null, PRAZDNY_ODBERATEL) }
  function vyber(id: number) {
    const z = zakaznici.find(x => x.id === id)
    if (!z) return
    setRezim("nic"); setMsg(null); onVyber(z.id, zakOdberatel(z))
  }

  async function ares() {
    setMsg(null)
    const r = await nactiAres(rezim === "novy" ? novy.ico : odb.ico)
    if (!r.data) { setMsg(r.chyba); return }
    const a = r.data
    if (rezim === "novy") setNovy(n => ({ ...n, ico: a.ico, firma: a.firma || n.firma, dic: a.dic || n.dic, ulice: a.ulice || n.ulice, mesto: a.mesto || n.mesto, psc: a.psc || n.psc }))
    else onZmena({ ...odb, ico: a.ico, jmeno: a.firma || odb.jmeno, dic: a.dic || odb.dic, ulice: a.ulice || odb.ulice, mesto: a.mesto || odb.mesto, psc: a.psc || odb.psc })
    setMsg(`Načteno z ARES: ${a.firma}`)
  }

  async function uloz() {
    setMsg(null)
    const z = Object.fromEntries(Object.entries(novy).map(([k, v]) => [k, v.trim()])) as typeof PRAZDNY_NOVY
    if (!z.firma && !z.jmeno && !z.prijmeni) { setMsg("Vyplň firmu nebo jméno a příjmení"); return }
    const ico = z.ico.replace(/\s+/g, "")
    const uzJe = ico && zakaznici.find(x => (x.ico ?? "").replace(/\s+/g, "") === ico)
    if (uzJe && !confirm(`Zákazník s IČO ${ico} už existuje (${zakLabel(uzJe)}). Opravdu založit dalšího?`)) return
    setBusy(true)
    const stitek = STITEK[projektKod ?? ""]
    const { data, error } = await supabase.from("zakaznici").insert([{ ...z, ico, projekty: stitek ? [stitek] : [] }])
      .select("id, jmeno, prijmeni, firma, ico, dic, ulice, mesto, psc, email").single()
    setBusy(false)
    if (error || !data) { setMsg(error?.message ?? "Uložení se nepovedlo"); return }
    onNovy(data as Zakaznik)
    onVyber(data.id, zakOdberatel(data as Zakaznik))
    setRezim("nic")
  }

  const icoSAres = (vlastnosti: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div style={{ display: "flex", gap: 6 }}><input {...vlastnosti} /><button type="button" onClick={ares} style={btn}>ARES</button></div>
  )

  return (
    <>
      <label style={lbl}>Vybrat ze zákazníků</label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 220px" }}>
          <VyberOdberatele key={zakaznikId ?? "nikdo"} vychozi={zakaznikId ? odb.jmeno : ""} style={inp} onVyber={vyber}
            volby={zakaznici.map(z => ({ id: z.id, label: zakLabel(z), detail: [z.ico && `IČO ${z.ico}`, z.mesto].filter(Boolean).join(" · ") }))
              .filter(v => v.label).sort((x, y) => x.label.localeCompare(y.label, "cs"))} />
        </div>
        <button type="button" onClick={zacniNovy} style={btn}>+ Vytvořit odběratele</button>
      </div>

      {rezim === "novy" && (
        <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
          <div style={mrizka}>
            <Pole label="IČO" sirka={3}>{icoSAres(pole("ico"))}</Pole>
            <Pole label="DIČ" sirka={3}><input {...pole("dic")} /></Pole>
            <Pole label="Firma" sirka={6}><input {...pole("firma")} /></Pole>
            <Pole label="Jméno" sirka={3}><input {...pole("jmeno")} /></Pole>
            <Pole label="Příjmení" sirka={3}><input {...pole("prijmeni")} /></Pole>
            <Pole label="Ulice" sirka={6}><input {...pole("ulice")} /></Pole>
            <Pole label="Město" sirka={4}><input {...pole("mesto")} /></Pole>
            <Pole label="PSČ" sirka={2}><input {...pole("psc")} /></Pole>
            <Pole label="E-mail" sirka={3}><input {...pole("email")} /></Pole>
            <Pole label="Telefon" sirka={3}><input {...pole("telefon")} /></Pole>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button type="button" onClick={uloz} disabled={busy} style={{ ...btn, background: "var(--ink)", color: "white", border: "none", opacity: busy ? 0.5 : 1 }}>{busy ? "Ukládám…" : "Uložit odběratele"}</button>
            <button type="button" onClick={() => { setRezim("nic"); setMsg(null) }} style={btn}>Zrušit</button>
          </div>
        </div>
      )}

      {rezim === "nic" && odb.jmeno && (
        <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: 10, background: "var(--fak-soft)", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
          <div style={{ fontSize: 13.5, color: "var(--ink)", lineHeight: 1.6 }}>
            <div style={{ fontWeight: 700 }}>{odb.jmeno}</div>
            <div>{[odb.ulice, `${odb.psc} ${odb.mesto}`.trim()].filter(Boolean).join(", ")}</div>
            <div>{[odb.ico && `IČO ${odb.ico}`, odb.dic && `DIČ ${odb.dic}`].filter(Boolean).join(" · ")}</div>
            <div style={{ color: "var(--muted)" }}>{odb.email}</div>
          </div>
          <button type="button" onClick={() => { setRezim("uprava"); setMsg(null) }} style={btn}>Upravit</button>
        </div>
      )}

      {rezim === "uprava" && (
        <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 10px" }}>Úprava platí jen pro tento doklad, kartu zákazníka nemění.</p>
          <div style={mrizka}>
            <Pole label="Jméno / firma" sirka={6}><input {...upr("jmeno")} /></Pole>
            <Pole label="IČO" sirka={3}>{icoSAres(upr("ico"))}</Pole>
            <Pole label="DIČ" sirka={3}><input {...upr("dic")} /></Pole>
            <Pole label="Ulice" sirka={6}><input {...upr("ulice")} /></Pole>
            <Pole label="Město" sirka={4}><input {...upr("mesto")} /></Pole>
            <Pole label="PSČ" sirka={2}><input {...upr("psc")} /></Pole>
            <Pole label="E-mail" sirka={6}><input {...upr("email")} /></Pole>
          </div>
          <button type="button" onClick={() => { setRezim("nic"); setMsg(null) }} style={{ ...btn, marginTop: 12 }}>Hotovo</button>
        </div>
      )}
      {msg && <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 8 }}>{msg}</div>}
    </>
  )
}
