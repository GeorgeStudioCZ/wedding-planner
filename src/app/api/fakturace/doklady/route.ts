import { NextRequest, NextResponse } from "next/server"
import { adminDb } from "@/lib/supabase-admin"
import { createClient } from "@/lib/supabase-server"

// Vystavení dokladu (faktura / záloha / nabídka) vlastním fakturačním systémem.
// Číslo se přiděluje v databázi v jedné transakci s uložením dokladu.
export async function POST(req: NextRequest) {
  try {
    const b = await req.json() as Record<string, unknown>
    const typ = String(b.typ ?? "")
    if (!["faktura", "zaloha", "nabidka"].includes(typ)) return NextResponse.json({ ok: false, error: "Neplatný typ dokladu" }, { status: 400 })
    const projektId = Number(b.projekt_id)
    if (!Number.isInteger(projektId)) return NextResponse.json({ ok: false, error: "Chybí projekt" }, { status: 400 })

    const odb = (b.odberatel ?? {}) as Record<string, unknown>
    if (!String(odb.jmeno ?? "").trim()) return NextResponse.json({ ok: false, error: "Vyplň jméno nebo firmu odběratele" }, { status: 400 })

    const polozky = Array.isArray(b.polozky) ? b.polozky as Record<string, unknown>[] : []
    if (polozky.length === 0) return NextResponse.json({ ok: false, error: "Doklad musí mít aspoň jednu položku" }, { status: 400 })
    for (const [i, p] of polozky.entries()) {
      const mn = Number(p.mnozstvi), cena = Number(p.cena)
      if (!String(p.nazev ?? "").trim()) return NextResponse.json({ ok: false, error: `Položka ${i + 1}: chybí název` }, { status: 400 })
      if (!Number.isFinite(mn) || mn <= 0) return NextResponse.json({ ok: false, error: `Položka ${i + 1}: množství musí být větší než 0` }, { status: 400 })
      if (!Number.isFinite(cena) || cena < 0) return NextResponse.json({ ok: false, error: `Položka ${i + 1}: neplatná cena` }, { status: 400 })
    }

    const db = adminDb()
    const { data: projekt } = await db.from("fakt_projekty").select("ucet, iban").eq("id", projektId).single()
    if (!projekt) return NextResponse.json({ ok: false, error: "Projekt neexistuje" }, { status: 404 })
    const { data: vyst } = await db.from("fakt_vystavovatel").select("obchodni_jmeno").eq("id", 1).single()
    if (!vyst?.obchodni_jmeno) {
      return NextResponse.json({ ok: false, error: "Chybí obchodní jméno vystavovatele — doplň ho v Nastavení fakturace." }, { status: 400 })
    }
    if (typ !== "nabidka" && (!projekt.ucet || !projekt.iban)) {
      return NextResponse.json({ ok: false, error: "Projekt nemá vyplněný bankovní účet — doplň ho v Nastavení fakturace." }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    const { data, error } = await db.rpc("fakt_vystav", {
      p: {
        projekt_id: projektId, typ,
        zakaznik_id: b.zakaznik_id ?? null,
        odberatel: {
          jmeno: String(odb.jmeno).trim(), ico: odb.ico ?? "", dic: odb.dic ?? "",
          ulice: odb.ulice ?? "", mesto: odb.mesto ?? "", psc: odb.psc ?? "", email: odb.email ?? "",
        },
        datum_vystaveni: b.datum_vystaveni || undefined,
        datum_splatnosti: b.datum_splatnosti || undefined,
        zpusob_platby: b.zpusob_platby ?? "",
        zpusob_doruceni: String(b.zpusob_doruceni ?? "").trim(),
        poznamka: b.poznamka ?? "",
        cislo_rucne: b.cislo_rucne ?? "",
        polozky: polozky.map(p => ({
          nazev: String(p.nazev).trim(), popis: String(p.popis ?? "").trim(),
          mnozstvi: Number(p.mnozstvi), jednotka: String(p.jednotka ?? "ks").trim() || "ks", cena: Number(p.cena),
        })),
        vytvoril: user?.id ?? null,
      },
    })
    if (error) {
      const msg = error.message.includes("fakt_doklady_cislo_key") ? "Doklad s tímto číslem už existuje" : error.message
      return NextResponse.json({ ok: false, error: msg }, { status: 400 })
    }
    const r = (Array.isArray(data) ? data[0] : data) as { doklad_id: number; doklad_cislo: string }
    return NextResponse.json({ ok: true, id: r.doklad_id, cislo: r.doklad_cislo })
  } catch (err: unknown) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}
