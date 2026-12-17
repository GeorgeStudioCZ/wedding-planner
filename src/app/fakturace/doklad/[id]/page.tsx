"use client"

import { useCallback, useEffect, useState } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { supabase } from "@/lib/supabase"
import AppShell from "@/components/AppShell"

type Doklad = {
  id: number; typ: "faktura" | "zaloha" | "nabidka" | "dobropis"; cislo: string; stav: "vystavena" | "zaplacena" | "storno"
  odberatel: { jmeno?: string; ico?: string; dic?: string; ulice?: string; mesto?: string; psc?: string; email?: string }
  vystavovatel: { obchodni_jmeno?: string | null; nazev?: string; kod?: string }
  datum_vystaveni: string; datum_splatnosti: string; zpusob_platby: string; zpusob_doruceni: string | null; vs: string; poznamka: string | null
  castka: number; zaplaceno_at: string | null; rucne_zadano: boolean
}
type Polozka = { id: number; poradi: number; nazev: string; popis: string | null; mnozstvi: number; jednotka: string; cena_jednotka: number; celkem: number }

const TYP: Record<Doklad["typ"], string> = { faktura: "Faktura", zaloha: "Zálohová faktura", nabidka: "Cenová nabídka", dobropis: "Dobropis" }
const SEZNAM: Record<Doklad["typ"], string> = { faktura: "/fakturace/vystavene", zaloha: "/fakturace/zalohove", nabidka: "/fakturace/nabidky", dobropis: "/fakturace/vystavene" }
const fKc = (n: number) => new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n).replace(/ /g, " ") + " Kč"
const fMn = (n: number) => new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 3 }).format(n).replace(/ /g, " ")
const fDat = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${Number(d)}. ${Number(m)}. ${y}` }
const lokalniDnes = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` }
const karta: React.CSSProperties = { border: "1px solid var(--line)", borderRadius: 14, background: "var(--surface)", padding: "16px 18px", marginBottom: 14 }
const btn: React.CSSProperties = { padding: "9px 16px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)", fontSize: 13, fontWeight: 600, cursor: "pointer", textDecoration: "none", display: "inline-block" }

export default function DokladDetail() {
  const { id } = useParams<{ id: string }>()
  const [d, setD] = useState<Doklad | null>(null)
  const [pol, setPol] = useState<Polozka[]>([])
  const [chyba, setChyba] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const nacti = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from("fakt_doklady").select("*").eq("id", id).single(),
      supabase.from("fakt_polozky").select("*").eq("doklad_id", id).order("poradi"),
    ])
    if (a.error) setChyba(a.error.message)
    setD(a.data as Doklad | null); setPol((b.data ?? []) as Polozka[])
  }, [id])
  useEffect(() => { nacti() }, [nacti])

  async function nastavStav(stav: "vystavena" | "zaplacena") {
    if (!d) return
    setBusy(true); setChyba(null)
    const { error } = await supabase.from("fakt_doklady").update({ stav, zaplaceno_at: stav === "zaplacena" ? lokalniDnes() : null }).eq("id", d.id)
    if (error) setChyba(error.message)
    await nacti(); setBusy(false)
  }

  if (!d) return <AppShell module="fak"><div style={{ padding: 24, color: "var(--muted)" }}>{chyba ?? "Načítám…"}</div></AppShell>
  const o = d.odberatel
  const stav = d.stav === "zaplacena" ? ["Zaplaceno", "#dcfce7", "#166534"] : d.stav === "storno" ? ["Storno", "#f3f4f6", "#6b7280"] : ["Nezaplaceno", "#fef3c7", "#92400e"]

  return (
    <AppShell module="fak">
      <div style={{ padding: "24px 24px 60px" }}>
        <Link href={SEZNAM[d.typ]} style={{ fontSize: 13, color: "var(--muted)", textDecoration: "none" }}>← {TYP[d.typ]}</Link>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", margin: "8px 0 16px" }}>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--ink)", margin: 0, fontFamily: "var(--font-mono)" }}>{d.cislo}</h1>
          <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 99, background: stav[1], color: stav[2] }}>{stav[0]}</span>
          {d.rucne_zadano && <span style={{ fontSize: 11.5, color: "var(--muted)" }}>číslo zadáno ručně</span>}
          <div style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a href={`/api/fakturace/doklady/${d.id}/pdf`} target="_blank" rel="noopener noreferrer" style={{ ...btn, background: "var(--ink)", color: "white", border: "1px solid var(--ink)" }}>Otevřít PDF</a>
            {d.typ !== "nabidka" && d.stav === "vystavena" && <button disabled={busy} onClick={() => nastavStav("zaplacena")} style={btn}>Označit jako zaplacenou</button>}
            {d.stav === "zaplacena" && <button disabled={busy} onClick={() => nastavStav("vystavena")} style={btn}>Vrátit na nezaplacenou</button>}
          </div>
        </div>
        {chyba && <div style={{ marginBottom: 12, padding: "9px 14px", borderRadius: 10, background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", fontSize: 13 }}>⚠ {chyba}</div>}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
          <div style={karta}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", marginBottom: 6 }}>Odběratel</div>
            <div style={{ fontWeight: 700 }}>{o.jmeno}</div>
            <div style={{ fontSize: 13.5, color: "var(--ink-2)", lineHeight: 1.5 }}>
              {o.ulice && <div>{o.ulice}</div>}
              {(o.psc || o.mesto) && <div>{[o.psc, o.mesto].filter(Boolean).join(" ")}</div>}
              {o.ico && <div>IČO: {o.ico}</div>}{o.dic && <div>DIČ: {o.dic}</div>}{o.email && <div>{o.email}</div>}
            </div>
          </div>
          <div style={karta}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", marginBottom: 6 }}>Údaje dokladu</div>
            <div style={{ fontSize: 13.5, lineHeight: 1.7 }}>
              <div>Vystavil: <b>{d.vystavovatel.obchodni_jmeno || d.vystavovatel.nazev}</b></div>
              <div>Vystaveno: <b>{fDat(d.datum_vystaveni)}</b></div>
              <div>{d.typ === "nabidka" ? "Platnost do" : "Splatnost"}: <b>{fDat(d.datum_splatnosti)}</b></div>
              <div>Variabilní symbol: <b>{d.vs}</b></div>
              <div>Způsob úhrady: <b>{d.zpusob_platby}</b></div>
              {d.zpusob_doruceni && <div>Způsob doručení: <b>{d.zpusob_doruceni}</b></div>}
              {d.zaplaceno_at && <div>Zaplaceno: <b>{fDat(d.zaplaceno_at)}</b></div>}
            </div>
          </div>
        </div>

        <div style={karta}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", marginBottom: 8 }}>Položky</div>
          {pol.map(p => (
            <div key={p.id} style={{ display: "flex", gap: 12, padding: "9px 0", borderTop: "1px solid var(--line)", fontSize: 13.5 }}>
              <div style={{ flex: 1 }}><div>{p.nazev}</div>{p.popis && <div style={{ fontSize: 12, color: "var(--muted)" }}>{p.popis}</div>}</div>
              <div style={{ color: "var(--muted)", whiteSpace: "nowrap" }}>{fMn(p.mnozstvi)} {p.jednotka} × {fKc(p.cena_jednotka)}</div>
              <div style={{ width: 120, textAlign: "right", fontFamily: "var(--font-mono)" }}>{fKc(p.celkem)}</div>
            </div>
          ))}
          <div style={{ textAlign: "right", marginTop: 12, paddingTop: 10, borderTop: "2px solid var(--ink)", fontSize: 18, fontWeight: 700 }}>{fKc(Number(d.castka))}</div>
          {d.poznamka && <div style={{ marginTop: 10, fontSize: 13, color: "var(--ink-2)", whiteSpace: "pre-wrap" }}>{d.poznamka}</div>}
        </div>
        <p style={{ fontSize: 12, color: "var(--muted)" }}>Vystavený doklad nelze upravit ani smazat. Opravuje se dobropisem nebo stornem (připravujeme).</p>
      </div>
    </AppShell>
  )
}
