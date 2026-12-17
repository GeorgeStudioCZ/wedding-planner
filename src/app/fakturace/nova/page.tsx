"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { supabase } from "@/lib/supabase"
import AppShell from "@/components/AppShell"
import VyberOdberatele from "@/components/VyberOdberatele"

type Projekt = { id: number; kod: string; nazev: string; ucet: string | null; splatnost_dni: number }
type Zakaznik = { id: number; jmeno: string; prijmeni: string; firma: string | null; ico: string | null; dic: string | null; ulice: string | null; mesto: string | null; psc: string | null; email: string | null }
type Polozka = { nazev: string; popis: string; mnozstvi: string; jednotka: string; cena: string }
type Typ = "faktura" | "zaloha" | "nabidka"

const TYP_LABEL: Record<Typ, string> = { faktura: "Faktura", zaloha: "Zálohová faktura", nabidka: "Cenová nabídka" }
const lbl: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 600, color: "var(--muted)", marginBottom: 5 }
const inp: React.CSSProperties = { width: "100%", padding: "8px 11px", borderRadius: 9, boxSizing: "border-box", border: "1.5px solid #e5e7eb", fontSize: 14, color: "var(--ink)", outline: "none", background: "white" }
const karta: React.CSSProperties = { border: "1px solid var(--line)", borderRadius: 14, background: "var(--surface)", padding: "16px 18px", marginBottom: 14 }
const h2: React.CSSProperties = { fontSize: 14, fontWeight: 700, color: "var(--ink)", margin: "0 0 12px" }
const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }

const lokalniDatum = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
function plusDny(iso: string, dny: number) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + dny); return lokalniDatum(d) }
const num = (s: string) => { const v = parseFloat(s.replace(/\s/g, "").replace(",", ".")); return isNaN(v) ? 0 : v }
const fKc = (n: number) => new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n).replace(/ /g, " ") + " Kč"
const zakLabel = (z: Zakaznik) => z.firma?.trim() || `${z.jmeno} ${z.prijmeni}`.trim()
const prazdna = (): Polozka => ({ nazev: "", popis: "", mnozstvi: "1", jednotka: "ks", cena: "" })

function Pole({ label, children }: { label: string; children: React.ReactNode }) { return <div><label style={lbl}>{label}</label>{children}</div> }

function NovaInner() {
  const router = useRouter()
  const params = useSearchParams()
  const typParam = params.get("typ") as Typ | null

  const [typ, setTyp] = useState<Typ>(typParam && typParam in TYP_LABEL ? typParam : "faktura")
  const [projekty, setProjekty] = useState<Projekt[]>([])
  const [zakaznici, setZakaznici] = useState<Zakaznik[]>([])
  const [projektId, setProjektId] = useState<number | null>(null)
  const [zakaznikId, setZakaznikId] = useState<number | null>(null)
  const [odb, setOdb] = useState({ jmeno: "", ico: "", dic: "", ulice: "", mesto: "", psc: "", email: "" })
  const [vystaveni, setVystaveni] = useState(lokalniDatum(new Date()))
  const [splatnostRuce, setSplatnostRuce] = useState<string | null>(null)
  const [zpusobRuce, setZpusob] = useState<string | null>(null)
  const [doruceni, setDoruceni] = useState("")
  const [seznamy, setSeznamy] = useState<{ typ: "uhrada" | "doruceni"; nazev: string }[]>([])
  const [poznamka, setPoznamka] = useState("")
  const [rucne, setRucne] = useState(false)
  const [cisloRucne, setCisloRucne] = useState("")
  const [polozky, setPolozky] = useState<Polozka[]>([prazdna()])
  const [busy, setBusy] = useState(false)
  const [chyba, setChyba] = useState<string | null>(null)
  const [aresMsg, setAresMsg] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      supabase.from("fakt_projekty").select("id, kod, nazev, ucet, splatnost_dni").eq("aktivni", true).order("poradi"),
      supabase.from("zakaznici").select("id, jmeno, prijmeni, firma, ico, dic, ulice, mesto, psc, email").order("firma").order("prijmeni"),
    ]).then(([p, z]) => {
      const pr = (p.data ?? []) as Projekt[]
      setProjekty(pr); setZakaznici((z.data ?? []) as Zakaznik[])
      setProjektId(cur => cur ?? pr[0]?.id ?? null)
    })
  }, [])

  useEffect(() => {
    supabase.from("fakt_ciselniky").select("typ, nazev").order("poradi").order("id")
      .then(({ data }) => setSeznamy((data ?? []) as { typ: "uhrada" | "doruceni"; nazev: string }[]))
  }, [])
  const uhrady = seznamy.filter(s => s.typ === "uhrada")
  const zpusob = zpusobRuce ?? uhrady[0]?.nazev ?? "Převodem"

  const projekt = projekty.find(p => p.id === projektId)
  const splatnost = splatnostRuce ?? plusDny(vystaveni, projekt?.splatnost_dni ?? 7)
  const celkem = useMemo(() => polozky.reduce((s, p) => s + Math.round(num(p.mnozstvi) * num(p.cena) * 100) / 100, 0), [polozky])
  const projektChybi = projekt && typ !== "nabidka" && !projekt.ucet

  function vyberZakaznika(id: number) {
    const z = zakaznici.find(x => x.id === id)
    if (!z) return
    setZakaznikId(z.id)
    setOdb({ jmeno: zakLabel(z), ico: z.ico ?? "", dic: z.dic ?? "", ulice: z.ulice ?? "", mesto: z.mesto ?? "", psc: z.psc ?? "", email: z.email ?? "" })
  }
  async function ares() {
    const ico = odb.ico.replace(/\s+/g, ""); setAresMsg(null)
    if (!ico) { setAresMsg("Nejdřív vyplň IČO"); return }
    try {
      const j = await (await fetch(`/api/ares?ico=${encodeURIComponent(ico)}`)).json()
      if (!j.ok) { setAresMsg(j.error ?? "Načtení se nepovedlo"); return }
      setOdb(o => ({ ...o, ico: j.ico, jmeno: j.firma || o.jmeno, dic: j.dic || o.dic, ulice: j.ulice || o.ulice, mesto: j.mesto || o.mesto, psc: j.psc || o.psc }))
      setAresMsg(`Načteno z ARES: ${j.firma}`)
    } catch { setAresMsg("Chyba spojení s ARES") }
  }
  const upravPolozku = (i: number, k: keyof Polozka, v: string) => setPolozky(ps => ps.map((p, j) => j === i ? { ...p, [k]: v } : p))

  async function vystav() {
    setChyba(null)
    if (!projektId) { setChyba("Vyber projekt"); return }
    if (!odb.jmeno.trim()) { setChyba("Vyplň odběratele"); return }
    const platne = polozky.filter(p => p.nazev.trim() || num(p.cena) > 0)
    if (platne.length === 0) { setChyba("Přidej aspoň jednu položku"); return }
    if (!confirm(`Vystavit ${TYP_LABEL[typ].toLowerCase()} pro ${odb.jmeno.trim()} na ${fKc(celkem)}?\nPo vystavení už ji nepůjde upravit ani smazat.`)) return
    setBusy(true)
    try {
      const res = await fetch("/api/fakturace/doklady", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          typ, projekt_id: projektId, zakaznik_id: zakaznikId, odberatel: odb,
          datum_vystaveni: vystaveni, datum_splatnosti: splatnost, zpusob_platby: zpusob, zpusob_doruceni: doruceni, poznamka,
          cislo_rucne: rucne ? cisloRucne.trim() : "",
          polozky: platne.map(p => ({ nazev: p.nazev, popis: p.popis, mnozstvi: num(p.mnozstvi), jednotka: p.jednotka, cena: num(p.cena) })),
        }),
      })
      const j = await res.json()
      if (!j.ok) { setChyba(j.error ?? "Vystavení se nepodařilo"); return }
      router.push(`/fakturace/doklad/${j.id}`)
    } catch (e) { setChyba(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }

  return (
    <AppShell module="fak">
      <div style={{ padding: "24px 24px 60px" }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--ink)", margin: "0 0 16px" }}>Nový doklad</h1>

        <div style={karta}>
          <h2 style={h2}>Doklad</h2>
          <div style={grid}>
            <Pole label="Typ">
              <select style={inp} value={typ} onChange={e => setTyp(e.target.value as Typ)}>
                {(Object.keys(TYP_LABEL) as Typ[]).map(t => <option key={t} value={t}>{TYP_LABEL[t]}</option>)}
              </select>
            </Pole>
            <Pole label="Projekt (řada, logo a účet)">
              <select style={inp} value={projektId ?? ""} onChange={e => setProjektId(Number(e.target.value))}>
                {projekty.map(p => <option key={p.id} value={p.id}>{p.kod} – {p.nazev}</option>)}
              </select>
            </Pole>
            <Pole label="Datum vystavení"><input type="date" style={inp} value={vystaveni} onChange={e => setVystaveni(e.target.value)} /></Pole>
            <Pole label={typ === "nabidka" ? "Platnost do" : "Datum splatnosti"}><input type="date" style={inp} value={splatnost} onChange={e => setSplatnostRuce(e.target.value)} /></Pole>
            <Pole label="Způsob úhrady">
              <select style={inp} value={zpusob} onChange={e => setZpusob(e.target.value)}>
                {uhrady.map(s => <option key={s.nazev} value={s.nazev}>{s.nazev}</option>)}
              </select>
            </Pole>
            <Pole label="Způsob doručení">
              <select style={inp} value={doruceni} onChange={e => setDoruceni(e.target.value)}>
                <option value="">— neuvádět —</option>
                {seznamy.filter(s => s.typ === "doruceni").map(s => <option key={s.nazev} value={s.nazev}>{s.nazev}</option>)}
              </select>
            </Pole>
          </div>
          {projektChybi && (
            <div style={{ marginTop: 12, padding: "9px 12px", borderRadius: 9, background: "#fef3c7", color: "#92400e", fontSize: 13 }}>
              Projekt {projekt?.kod} nemá vyplněný bankovní účet. Doplň ho v Nastavení fakturace, jinak doklad nepůjde vystavit.
            </div>
          )}
          <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 14, fontSize: 13, color: "var(--ink)", cursor: "pointer" }}>
            <input type="checkbox" checked={rucne} onChange={e => setRucne(e.target.checked)} />
            Přepisuju starší doklad – zadám jeho číslo ručně (řada na něj naváže)
          </label>
          {rucne && <div style={{ marginTop: 10, maxWidth: 260 }}><input style={inp} placeholder="např. GS-2611/0003" value={cisloRucne} onChange={e => setCisloRucne(e.target.value)} /></div>}
        </div>

        <div style={karta}>
          <h2 style={h2}>Odběratel</h2>
          <div style={{ marginBottom: 12 }}>
            <label style={lbl}>Vybrat ze zákazníků</label>
            <VyberOdberatele style={inp} onVyber={vyberZakaznika}
              volby={zakaznici.map(z => ({ id: z.id, label: zakLabel(z), detail: [z.ico && `IČO ${z.ico}`, z.mesto].filter(Boolean).join(" · ") }))
                .filter(v => v.label).sort((x, y) => x.label.localeCompare(y.label, "cs"))} />
          </div>
          <div style={grid}>
            <Pole label="Jméno / firma"><input style={inp} value={odb.jmeno} onChange={e => setOdb({ ...odb, jmeno: e.target.value })} /></Pole>
            <Pole label="IČO"><div style={{ display: "flex", gap: 6 }}>
              <input style={inp} value={odb.ico} onChange={e => setOdb({ ...odb, ico: e.target.value })} />
              <button type="button" onClick={ares} style={{ padding: "6px 10px", borderRadius: 9, border: "1px solid var(--line)", background: "var(--surface)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>ARES</button>
            </div></Pole>
            <Pole label="DIČ"><input style={inp} value={odb.dic} onChange={e => setOdb({ ...odb, dic: e.target.value })} /></Pole>
            <Pole label="Ulice"><input style={inp} value={odb.ulice} onChange={e => setOdb({ ...odb, ulice: e.target.value })} /></Pole>
            <Pole label="Město"><input style={inp} value={odb.mesto} onChange={e => setOdb({ ...odb, mesto: e.target.value })} /></Pole>
            <Pole label="PSČ"><input style={inp} value={odb.psc} onChange={e => setOdb({ ...odb, psc: e.target.value })} /></Pole>
            <Pole label="E-mail"><input style={inp} value={odb.email} onChange={e => setOdb({ ...odb, email: e.target.value })} /></Pole>
          </div>
          {aresMsg && <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 8 }}>{aresMsg}</div>}
        </div>

        <div style={karta}>
          <h2 style={h2}>Položky</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {polozky.map((p, i) => (
              <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 10, display: "grid", gridTemplateColumns: "minmax(180px,2fr) 80px 70px 110px 110px auto", gap: 8, alignItems: "end" }}>
                <div style={{ gridColumn: "1 / -1" }}><input style={inp} placeholder="Název položky" value={p.nazev} onChange={e => upravPolozku(i, "nazev", e.target.value)} /></div>
                <div style={{ gridColumn: "1 / 2" }}><label style={lbl}>Popis (volitelný)</label><input style={inp} value={p.popis} onChange={e => upravPolozku(i, "popis", e.target.value)} /></div>
                <div><label style={lbl}>Množství</label><input style={inp} inputMode="decimal" value={p.mnozstvi} onChange={e => upravPolozku(i, "mnozstvi", e.target.value)} /></div>
                <div><label style={lbl}>Jedn.</label><input style={inp} value={p.jednotka} onChange={e => upravPolozku(i, "jednotka", e.target.value)} /></div>
                <div><label style={lbl}>Cena / jedn.</label><input style={inp} inputMode="decimal" value={p.cena} onChange={e => upravPolozku(i, "cena", e.target.value)} /></div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{fKc(Math.round(num(p.mnozstvi) * num(p.cena) * 100) / 100)}</div>
                  {polozky.length > 1 && <button type="button" onClick={() => setPolozky(ps => ps.filter((_, j) => j !== i))} style={{ fontSize: 12, color: "#b91c1c", background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}>Odebrat</button>}
                </div>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setPolozky(ps => [...ps, prazdna()])} style={{ marginTop: 10, padding: "7px 12px", borderRadius: 9, border: "1px solid var(--line)", background: "var(--surface)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>+ Přidat položku</button>
          <div style={{ textAlign: "right", marginTop: 14, fontSize: 18, fontWeight: 700, color: "var(--ink)" }}>Celkem: {fKc(celkem)}</div>
          <div style={{ textAlign: "right", fontSize: 12, color: "var(--muted)" }}>Nejsem plátce DPH</div>
        </div>

        <div style={karta}>
          <h2 style={h2}>Poznámka na dokladu</h2>
          <textarea style={{ ...inp, minHeight: 70, resize: "vertical", fontFamily: "inherit" }} value={poznamka} onChange={e => setPoznamka(e.target.value)} />
        </div>

        {chyba && <div style={{ marginBottom: 12, padding: "9px 14px", borderRadius: 10, background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", fontSize: 13 }}>⚠ {chyba}</div>}
        <button type="button" onClick={vystav} disabled={busy || !!projektChybi} style={{ padding: "11px 22px", borderRadius: 11, border: "none", background: "var(--ink)", color: "white", fontSize: 14, fontWeight: 600, cursor: busy || projektChybi ? "not-allowed" : "pointer", opacity: busy || projektChybi ? 0.5 : 1 }}>
          {busy ? "Vystavuji…" : `Vystavit ${TYP_LABEL[typ].toLowerCase()}`}
        </button>
      </div>
    </AppShell>
  )
}

export default function NovaPage() { return <Suspense fallback={null}><NovaInner /></Suspense> }
