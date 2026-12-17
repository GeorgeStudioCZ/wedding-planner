"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { supabase } from "@/lib/supabase"
import AppShell from "@/components/AppShell"

type Typ = "faktura" | "zaloha" | "nabidka"
type Radek = {
  id: number; cislo: string; stav: "vystavena" | "zaplacena" | "storno"; projekt_id: number
  odberatel: { jmeno?: string }; datum_vystaveni: string; datum_splatnosti: string; castka: number; zaplaceno_at: string | null
}
type Projekt = { id: number; kod: string }

const fKc = (n: number) => new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 2 }).format(n).replace(/ /g, " ") + " Kč"
const fDat = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${Number(d)}. ${Number(m)}. ${y}` }
const dnes = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` }

const sel: React.CSSProperties = { padding: "8px 11px", borderRadius: 9, border: "1.5px solid #e5e7eb", fontSize: 13.5, background: "white", color: "var(--ink)" }

export default function FakturaSeznam({ typ, titulek, popis, nova }: { typ: Typ; titulek: string; popis: string; nova: string }) {
  const [radky, setRadky] = useState<Radek[] | null>(null)
  const [projekty, setProjekty] = useState<Projekt[]>([])
  const [fProjekt, setFProjekt] = useState("")
  const [fStav, setFStav] = useState("")
  const [hledat, setHledat] = useState("")
  const [chyba, setChyba] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      supabase.from("fakt_doklady").select("id, cislo, stav, projekt_id, odberatel, datum_vystaveni, datum_splatnosti, castka, zaplaceno_at").eq("typ", typ).order("datum_vystaveni", { ascending: false }).order("id", { ascending: false }),
      supabase.from("fakt_projekty").select("id, kod").order("poradi"),
    ]).then(([d, p]) => {
      if (d.error) setChyba(d.error.message)
      setRadky((d.data ?? []) as Radek[]); setProjekty((p.data ?? []) as Projekt[])
    })
  }, [typ])

  const kod = (id: number) => projekty.find(p => p.id === id)?.kod ?? "?"
  const dnesIso = dnes()
  const poSplatnosti = (r: Radek) => r.stav === "vystavena" && r.datum_splatnosti < dnesIso

  const filtrovane = useMemo(() => (radky ?? []).filter(r =>
    (!fProjekt || String(r.projekt_id) === fProjekt) &&
    (!fStav || (fStav === "po" ? poSplatnosti(r) : r.stav === fStav)) &&
    (!hledat || (r.cislo + " " + (r.odberatel.jmeno ?? "")).toLowerCase().includes(hledat.toLowerCase()))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [radky, fProjekt, fStav, hledat])

  const sum = (f: (r: Radek) => boolean) => filtrovane.filter(f).reduce((s, r) => s + Number(r.castka), 0)
  const neuhrazeno = sum(r => r.stav === "vystavena")

  const stitek = (r: Radek) => {
    const [t, bg, fg] = r.stav === "zaplacena" ? ["Zaplaceno", "#dcfce7", "#166534"] : r.stav === "storno" ? ["Storno", "#f3f4f6", "#6b7280"]
      : poSplatnosti(r) ? ["Po splatnosti", "#fee2e2", "#b91c1c"] : ["Nezaplaceno", "#fef3c7", "#92400e"]
    return <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 99, background: bg, color: fg, whiteSpace: "nowrap" }}>{t}</span>
  }
  const GRID = "150px 60px minmax(160px,1fr) 110px 110px 120px 120px"

  return (
    <AppShell module="fak">
      <div style={{ padding: "24px 24px 48px", maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--ink)", margin: 0 }}>{titulek}</h1>
            <p style={{ fontSize: 13, color: "var(--muted)", margin: "4px 0 0" }}>{popis}</p>
          </div>
          <Link href={nova} style={{ marginLeft: "auto", padding: "9px 16px", borderRadius: 10, background: "var(--ink)", color: "white", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>+ Nový doklad</Link>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <input style={{ ...sel, minWidth: 200 }} placeholder="Hledat číslo nebo odběratele…" value={hledat} onChange={e => setHledat(e.target.value)} />
          <select style={sel} value={fProjekt} onChange={e => setFProjekt(e.target.value)}>
            <option value="">Všechny projekty</option>
            {projekty.map(p => <option key={p.id} value={p.id}>{p.kod}</option>)}
          </select>
          <select style={sel} value={fStav} onChange={e => setFStav(e.target.value)}>
            <option value="">Všechny stavy</option>
            <option value="vystavena">Nezaplaceno</option>
            <option value="po">Po splatnosti</option>
            <option value="zaplacena">Zaplaceno</option>
            <option value="storno">Storno</option>
          </select>
          <span style={{ marginLeft: "auto", fontSize: 13, color: "var(--muted)", alignSelf: "center" }}>
            {filtrovane.length} dokladů · neuhrazeno <b style={{ color: "var(--ink)" }}>{fKc(neuhrazeno)}</b>
          </span>
        </div>

        {chyba && <div style={{ marginBottom: 12, padding: "9px 14px", borderRadius: 10, background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", fontSize: 13 }}>⚠ {chyba}</div>}

        <div style={{ border: "1px solid var(--line)", borderRadius: 14, background: "var(--surface)", overflow: "auto" }}>
          <div style={{ minWidth: 800 }}>
            <div style={{ display: "grid", gridTemplateColumns: GRID, gap: 10, padding: "10px 16px", fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".06em", borderBottom: "1px solid var(--line)" }}>
              <div>Číslo</div><div>Proj.</div><div>Odběratel</div><div>Vystaveno</div><div>Splatnost</div><div style={{ textAlign: "right" }}>Částka</div><div>Stav</div>
            </div>
            {radky === null && <div style={{ padding: 20, color: "var(--muted)", fontSize: 14 }}>Načítám…</div>}
            {radky && filtrovane.length === 0 && <div style={{ padding: 28, textAlign: "center", color: "var(--muted)", fontSize: 14 }}>Zatím žádné doklady.</div>}
            {filtrovane.map(r => (
              <Link key={r.id} href={`/fakturace/doklad/${r.id}`} style={{ display: "grid", gridTemplateColumns: GRID, gap: 10, padding: "11px 16px", alignItems: "center", textDecoration: "none", color: "var(--ink)", fontSize: 13.5, borderBottom: "1px solid var(--line)" }}>
                <div style={{ fontFamily: "var(--font-mono)", fontWeight: 600 }}>{r.cislo}</div>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--muted)" }}>{kod(r.projekt_id)}</div>
                <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.odberatel.jmeno}</div>
                <div>{fDat(r.datum_vystaveni)}</div>
                <div>{fDat(r.datum_splatnosti)}</div>
                <div style={{ textAlign: "right", fontFamily: "var(--font-mono)" }}>{fKc(Number(r.castka))}</div>
                <div>{stitek(r)}</div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  )
}
