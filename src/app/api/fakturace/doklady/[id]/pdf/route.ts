import { NextRequest, NextResponse } from "next/server"
import { adminDb } from "@/lib/supabase-admin"
import { vytvorPdf, PdfDoklad, PdfPolozka } from "@/lib/fakt-pdf"

export const runtime = "nodejs"

// PDF vystaveného dokladu — vždy z uložených údajů (snapshot v době vystavení)
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params
    const db = adminDb()
    const { data: d } = await db.from("fakt_doklady").select("*").eq("id", id).single()
    if (!d) return NextResponse.json({ ok: false, error: "Doklad nenalezen" }, { status: 404 })
    const { data: pol } = await db.from("fakt_polozky").select("*").eq("doklad_id", id).order("poradi")

    async function obrazek(path: string | null | undefined): Promise<Buffer | null> {
      if (!path) return null
      const { data } = await db.storage.from("fakt-assets").download(path)
      return data ? Buffer.from(await data.arrayBuffer()) : null
    }
    const v = d.vystavovatel as { logo_path?: string | null; razitko_path?: string | null }
    const [logo, razitko] = await Promise.all([obrazek(v.logo_path), obrazek(v.razitko_path)])

    const doklad: PdfDoklad = {
      typ: d.typ, cislo: d.cislo, vs: d.vs, mena: d.mena, castka: Number(d.castka),
      datum_vystaveni: d.datum_vystaveni, datum_splatnosti: d.datum_splatnosti,
      zpusob_platby: d.zpusob_platby, zpusob_doruceni: d.zpusob_doruceni, poznamka: d.poznamka, odberatel: d.odberatel, vystavovatel: d.vystavovatel,
    }
    const polozky: PdfPolozka[] = (pol ?? []).map(p => ({
      nazev: p.nazev, popis: p.popis, mnozstvi: Number(p.mnozstvi), jednotka: p.jednotka,
      cena_jednotka: Number(p.cena_jednotka), celkem: Number(p.celkem),
    }))
    const buf = await vytvorPdf(doklad, polozky, { logo, razitko })
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${String(d.cislo).replace(/[^A-Za-z0-9_-]/g, "-")}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    })
  } catch (err: unknown) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}
