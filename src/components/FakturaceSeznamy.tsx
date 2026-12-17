"use client"

import { useCallback, useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"

type Polozka = { id: number; typ: "uhrada" | "doruceni"; nazev: string; poradi: number }

const inp: React.CSSProperties = { flex: 1, minWidth: 0, padding: "7px 10px", borderRadius: 9, border: "1.5px solid #e5e7eb", fontSize: 14, color: "var(--ink)", background: "white", outline: "none" }
const btn: React.CSSProperties = { padding: "6px 10px", borderRadius: 9, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }

function Seznam({ titulek, typ, polozky, onChanged, onChyba }: {
  titulek: string; typ: Polozka["typ"]; polozky: Polozka[]; onChanged: () => void; onChyba: (s: string | null) => void
}) {
  const [nova, setNova] = useState("")

  async function proved(akce: PromiseLike<{ error: { message: string } | null }>) {
    onChyba(null)
    const { error } = await akce
    if (error) onChyba(error.message.includes("duplicate") ? "Taková položka už v seznamu je" : error.message)
    onChanged()
  }
  function pridej() {
    const nazev = nova.trim()
    if (!nazev) return
    setNova("")
    proved(supabase.from("fakt_ciselniky").insert({ typ, nazev, poradi: Math.max(0, ...polozky.map(p => p.poradi)) + 1 }))
  }
  async function posun(i: number, o: -1 | 1) {
    const poradi = [...polozky]
    const [p] = poradi.splice(i, 1)
    poradi.splice(i + o, 0, p)
    onChyba(null)
    for (const [n, x] of poradi.entries()) {
      const { error } = await supabase.from("fakt_ciselniky").update({ poradi: n + 1 }).eq("id", x.id)
      if (error) onChyba(error.message)
    }
    onChanged()
  }

  return (
    <div>
      <h3 style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", margin: "0 0 8px" }}>{titulek}</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {polozky.map((p, i) => (
          <div key={p.id} style={{ display: "flex", gap: 6 }}>
            <input style={inp} defaultValue={p.nazev} aria-label={titulek}
              onBlur={e => { const v = e.target.value.trim(); if (v && v !== p.nazev) proved(supabase.from("fakt_ciselniky").update({ nazev: v }).eq("id", p.id)); else e.target.value = p.nazev }}
              onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur() }} />
            <button type="button" style={btn} disabled={i === 0} onClick={() => posun(i, -1)} title="Nahoru">↑</button>
            <button type="button" style={btn} disabled={i === polozky.length - 1} onClick={() => posun(i, 1)} title="Dolů">↓</button>
            <button type="button" style={{ ...btn, color: "#b91c1c" }} title="Smazat"
              onClick={() => { if (confirm(`Smazat „${p.nazev}“ ze seznamu? Na už vystavených dokladech zůstane.`)) proved(supabase.from("fakt_ciselniky").delete().eq("id", p.id)) }}>✕</button>
          </div>
        ))}
        <div style={{ display: "flex", gap: 6 }}>
          <input style={inp} placeholder="Nová položka…" value={nova} onChange={e => setNova(e.target.value)} onKeyDown={e => { if (e.key === "Enter") pridej() }} />
          <button type="button" style={btn} onClick={pridej}>+ Přidat</button>
        </div>
      </div>
    </div>
  )
}

// Editace seznamů „způsob úhrady“ a „způsob doručení“ pro nový doklad
export default function FakturaceSeznamy() {
  const [polozky, setPolozky] = useState<Polozka[]>([])
  const [chyba, setChyba] = useState<string | null>(null)

  const nacti = useCallback(async () => {
    const { data, error } = await supabase.from("fakt_ciselniky").select("*").order("poradi").order("id")
    if (error) setChyba(error.message)
    setPolozky((data ?? []) as Polozka[])
  }, [])
  useEffect(() => { nacti() }, [nacti])

  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 14, background: "var(--surface)", padding: "16px 18px", marginBottom: 8 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", margin: 0 }}>Seznamy pro doklady</h2>
      <p style={{ fontSize: 12, color: "var(--muted)", margin: "3px 0 12px" }}>První způsob úhrady se na novém dokladu předvyplní. QR platba se tiskne jen u úhrady převodem. Změny se ukládají hned.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18 }}>
        <Seznam titulek="Způsob úhrady" typ="uhrada" polozky={polozky.filter(p => p.typ === "uhrada")} onChanged={nacti} onChyba={setChyba} />
        <Seznam titulek="Způsob doručení" typ="doruceni" polozky={polozky.filter(p => p.typ === "doruceni")} onChanged={nacti} onChyba={setChyba} />
      </div>
      {chyba && <div style={{ fontSize: 12.5, color: "#b91c1c", marginTop: 8 }}>{chyba}</div>}
    </div>
  )
}
