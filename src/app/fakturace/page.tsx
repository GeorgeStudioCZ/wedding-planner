"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { supabase } from "@/lib/supabase"
import AppShell from "@/components/AppShell"

type Projekt = { id: number; kod: string; nazev: string; ucet: string | null; obchodni_jmeno: string | null; ico: string | null; ulice: string | null; logo_path: string | null }

export default function FakturaceDashboard() {
  const [projekty, setProjekty] = useState<Projekt[] | null>(null)

  useEffect(() => {
    supabase.from("fakt_projekty").select("id, kod, nazev, ucet, obchodni_jmeno, ico, ulice, logo_path").eq("aktivni", true).order("poradi")
      .then(({ data }) => setProjekty((data ?? []) as Projekt[]))
  }, [])

  const chybi = (p: Projekt) => [
    !p.obchodni_jmeno && "obchodní jméno", !p.ico && "IČO", !p.ulice && "adresa", !p.ucet && "účet", !p.logo_path && "logo",
  ].filter(Boolean) as string[]

  return (
    <AppShell module="fak">
      <div style={{ padding: "24px 24px 48px", maxWidth: 1000, margin: "0 auto" }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--ink)", margin: 0 }}>Fakturace</h1>
        <p style={{ fontSize: 13, color: "var(--muted)", margin: "4px 0 20px" }}>Přehled faktur a stavu nastavení projektů</p>

        <div style={{ border: "1.5px dashed #d1d5db", borderRadius: 14, padding: "22px 24px", background: "var(--surface)", marginBottom: 20 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>Součty, neuhrazené a faktury po splatnosti</div>
          <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 4 }}>Objeví se, jakmile bude možné vystavovat faktury (etapa 2 a 3).</div>
        </div>

        <h2 style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", margin: "0 0 10px" }}>Připravenost projektů</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12 }}>
          {projekty === null && <span style={{ color: "var(--muted)", fontSize: 14 }}>Načítám…</span>}
          {projekty?.map(p => {
            const c = chybi(p)
            return (
              <Link key={p.id} href="/fakturace/nastaveni" style={{ textDecoration: "none", border: "1px solid var(--line)", borderRadius: 14, padding: "14px 16px", background: "var(--surface)", display: "block" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, fontWeight: 700, padding: "3px 9px", borderRadius: 7, background: "var(--ink)", color: "white" }}>{p.kod}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{p.nazev}</span>
                  <span style={{ marginLeft: "auto", fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 99, background: c.length ? "#fef3c7" : "#dcfce7", color: c.length ? "#92400e" : "#166534" }}>
                    {c.length ? "Doplnit" : "Připraveno"}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 8 }}>
                  {p.ucet ?? "bez účtu"}{c.length ? ` · chybí: ${c.join(", ")}` : ""}
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </AppShell>
  )
}
