"use client"

import { useState } from "react"

type Volba = { id: number; label: string; detail: string }

// bez diakritiky a velikosti písmen, ať „cizkova“ najde „Čížková“
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

/** Rozbalovací seznam zákazníků přímo pod políčkem: hledání psaním, posouvání, šipky a Enter */
export default function VyberOdberatele({ volby, style, onVyber, vychozi = "" }: { volby: Volba[]; style: React.CSSProperties; onVyber: (id: number) => void; vychozi?: string }) {
  const [text, setText] = useState(vychozi)
  const [hledat, setHledat] = useState("")
  const [otevreno, setOtevreno] = useState(false)
  const [aktivni, setAktivni] = useState(0)

  const q = norm(hledat.trim())
  const nalezene = q ? volby.filter(v => norm(`${v.label} ${v.detail}`).includes(q)) : volby

  function otevri() { setOtevreno(true); setHledat(""); setAktivni(0) }
  function vyber(v: Volba) { setText(v.label); setOtevreno(false); onVyber(v.id) }
  function klavesa(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      if (!otevreno) { otevri(); return }
      const n = Math.max(0, Math.min(nalezene.length - 1, aktivni + (e.key === "ArrowDown" ? 1 : -1)))
      setAktivni(n)
      document.getElementById(`odberatel-${n}`)?.scrollIntoView({ block: "nearest" })
    } else if (e.key === "Enter" && otevreno && nalezene[aktivni]) {
      e.preventDefault(); vyber(nalezene[aktivni])
    } else if (e.key === "Escape") setOtevreno(false)
  }

  return (
    <div style={{ position: "relative" }}>
      <input style={{ ...style, paddingRight: 34 }} role="combobox" aria-expanded={otevreno} aria-controls="odberatel-seznam" autoComplete="off"
        placeholder="Vyber odběratele nebo začni psát…" value={text}
        onFocus={e => { e.target.select(); otevri() }} onClick={() => { if (!otevreno) otevri() }} onBlur={() => setOtevreno(false)}
        onChange={e => { setText(e.target.value); setHledat(e.target.value); setOtevreno(true); setAktivni(0) }}
        onKeyDown={klavesa} />
      <span aria-hidden style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", fontSize: 10, color: "var(--muted)" }}>▼</span>
      {otevreno && (
        <div id="odberatel-seznam" role="listbox" style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, maxHeight: 420, overflowY: "auto", overscrollBehavior: "contain", background: "white", border: "1px solid var(--line)", borderRadius: 10, boxShadow: "0 12px 32px rgba(0,0,0,0.14)", zIndex: 40 }}>
          {nalezene.map((v, i) => (
            <div key={v.id} id={`odberatel-${i}`} role="option" aria-selected={i === aktivni}
              onMouseDown={e => { e.preventDefault(); vyber(v) }} onMouseEnter={() => setAktivni(i)}
              style={{ padding: "9px 12px", cursor: "pointer", display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, color: "var(--ink)", background: i === aktivni ? "var(--fak-soft)" : "transparent" }}>
              <span style={{ fontWeight: 600 }}>{v.label}</span>
              <span style={{ color: "var(--muted)", fontSize: 12.5, textAlign: "right" }}>{v.detail}</span>
            </div>
          ))}
          {nalezene.length === 0 && <div style={{ padding: "10px 12px", fontSize: 13, color: "var(--muted)" }}>Nikdo nenalezen — založ ho tlačítkem „Vytvořit odběratele“.</div>}
        </div>
      )}
    </div>
  )
}
