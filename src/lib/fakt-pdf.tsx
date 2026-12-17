import React from "react"
import { Document, Page, Text, View, Image, Font, StyleSheet, renderToBuffer } from "@react-pdf/renderer"
import QRCode from "qrcode"
import { ROBOTO_REGULAR, ROBOTO_BOLD } from "@/lib/pdf-fonts"

Font.register({ family: "Roboto", fonts: [{ src: ROBOTO_REGULAR, fontWeight: 400 }, { src: ROBOTO_BOLD, fontWeight: 700 }] })

// ── Typy (odpovídají tabulkám fakt_doklady / fakt_polozky) ───────────────────
export type PdfOdberatel = { jmeno?: string; ico?: string; dic?: string; ulice?: string; mesto?: string; psc?: string; email?: string }
export type PdfVystavovatel = {
  obchodni_jmeno?: string | null; nazev?: string; ico?: string | null; dic?: string | null
  ulice?: string | null; mesto?: string | null; psc?: string | null
  email?: string | null; telefon?: string | null; web?: string | null
  ucet?: string | null; iban?: string | null; swift?: string | null
  text_dph?: string | null; paticka?: string | null
}
export type PdfDoklad = {
  typ: "faktura" | "zaloha" | "nabidka" | "dobropis"
  cislo: string; vs: string; mena: string; castka: number
  datum_vystaveni: string; datum_splatnosti: string; zpusob_platby: string; poznamka: string | null
  odberatel: PdfOdberatel; vystavovatel: PdfVystavovatel
}
export type PdfPolozka = { nazev: string; popis: string | null; mnozstvi: number; jednotka: string; cena_jednotka: number; celkem: number }

const TITULEK: Record<PdfDoklad["typ"], string> = {
  faktura: "Faktura", zaloha: "Zálohová faktura", nabidka: "Cenová nabídka", dobropis: "Dobropis",
}

const fKc = (n: number, mena = "CZK") =>
  new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n).replace(/ /g, " ") + " " + (mena === "CZK" ? "Kč" : mena)
const fMn = (n: number) => new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 3 }).format(n).replace(/ /g, " ")
const fDat = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${Number(d)}. ${Number(m)}. ${y}` }

const C = { ink: "#111827", muted: "#6b7280", line: "#e5e7eb", soft: "#f3f4f6" }
const st = StyleSheet.create({
  page: { fontFamily: "Roboto", fontSize: 9.5, color: C.ink, padding: 40, paddingBottom: 60 },
  hlava: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 22 },
  titulek: { fontSize: 20, fontWeight: 700, textAlign: "right" },
  cislo: { fontSize: 12, textAlign: "right", marginTop: 3, color: C.muted },
  dvaSloupce: { flexDirection: "row", gap: 20, marginBottom: 16 },
  box: { flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: 10 },
  boxNadpis: { fontSize: 8, fontWeight: 700, color: C.muted, textTransform: "uppercase", marginBottom: 5, letterSpacing: 0.6 },
  jmeno: { fontSize: 11, fontWeight: 700, marginBottom: 2 },
  radek: { marginTop: 1.5 },
  platba: { flexDirection: "row", gap: 20, marginBottom: 18 },
  kv: { flexDirection: "row", marginBottom: 3 },
  k: { width: 95, color: C.muted },
  v: { flex: 1, fontWeight: 700 },
  thead: { flexDirection: "row", backgroundColor: C.soft, borderRadius: 4, paddingVertical: 6, paddingHorizontal: 6, fontWeight: 700, fontSize: 8.5 },
  trow: { flexDirection: "row", paddingVertical: 6, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: C.line },
  cNazev: { flex: 1 }, cMn: { width: 55, textAlign: "right" }, cJ: { width: 40, paddingLeft: 6 },
  cCena: { width: 80, textAlign: "right" }, cCelkem: { width: 85, textAlign: "right" },
  popis: { fontSize: 8, color: C.muted, marginTop: 2 },
  soucet: { alignSelf: "flex-end", marginTop: 12, borderTopWidth: 2, borderTopColor: C.ink, paddingTop: 6, flexDirection: "row", gap: 16, minWidth: 230, justifyContent: "space-between" },
  soucetT: { fontSize: 11, fontWeight: 700 }, soucetC: { fontSize: 14, fontWeight: 700 },
  dph: { alignSelf: "flex-end", color: C.muted, fontSize: 8.5, marginTop: 4 },
  poznamka: { marginTop: 16, fontSize: 9 },
  paticka: { position: "absolute", left: 40, right: 40, bottom: 24, fontSize: 7.5, color: C.muted, textAlign: "center", borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6 },
  dole: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 22 },
  qrBox: { alignItems: "center" },
  qr: { width: 92, height: 92 }, qrT: { fontSize: 7.5, color: C.muted, marginTop: 2 },
})

function adresa(o: { ulice?: string | null; mesto?: string | null; psc?: string | null }) {
  const radek2 = [o.psc, o.mesto].filter(Boolean).join(" ")
  return [o.ulice, radek2].filter(Boolean) as string[]
}

// QR platba (český standard SPD)
async function qrDataUrl(d: PdfDoklad): Promise<string | null> {
  const iban = d.vystavovatel.iban
  if (!iban || d.typ === "nabidka") return null
  const msg = `${TITULEK[d.typ]} ${d.cislo}`.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\*/g, " ").slice(0, 60)
  const spd = `SPD*1.0*ACC:${iban}*AM:${d.castka.toFixed(2)}*CC:${d.mena}*X-VS:${d.vs}*MSG:${msg}`
  return QRCode.toDataURL(spd, { margin: 1, width: 280, errorCorrectionLevel: "M" })
}

export type PdfObrazky = { logo?: Buffer | null; razitko?: Buffer | null }

// Přesný rozměr obrázku vepsaného do rámečku (z hlavičky PNG/JPG), aby byl zarovnaný k okraji
function vepsat(b: Buffer, maxW: number, maxH: number): { width: number; height: number } | { maxWidth: number; maxHeight: number } {
  let w = 0, h = 0
  if (b.length > 24 && b.toString("ascii", 1, 4) === "PNG") { w = b.readUInt32BE(16); h = b.readUInt32BE(20) }
  else if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) break
      const m = b[i + 1]
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break }
      i += 2 + b.readUInt16BE(i + 2)
    }
  }
  if (!w || !h) return { maxWidth: maxW, maxHeight: maxH }
  const k = Math.min(maxW / w, maxH / h)
  return { width: w * k, height: h * k }
}

function FakturaDoc({ d, polozky, qr, obr }: { d: PdfDoklad; polozky: PdfPolozka[]; qr: string | null; obr: PdfObrazky }) {
  const v = d.vystavovatel, o = d.odberatel
  const jmenoVyst = v.obchodni_jmeno || v.nazev || ""
  return (
    <Document title={`${TITULEK[d.typ]} ${d.cislo}`} author={jmenoVyst} language="cs">
      <Page size="A4" style={st.page}>
        <View style={st.hlava}>
          <View>{obr.logo ? <Image src={obr.logo} style={vepsat(obr.logo, 210, 100)} /> : <Text style={{ fontSize: 16, fontWeight: 700 }}>{jmenoVyst}</Text>}</View>
          <View>
            <Text style={st.titulek}>{TITULEK[d.typ]}</Text>
            <Text style={st.cislo}>č. {d.cislo}</Text>
          </View>
        </View>

        <View style={st.dvaSloupce}>
          <View style={st.box}>
            <Text style={st.boxNadpis}>Dodavatel</Text>
            <Text style={st.jmeno}>{jmenoVyst}</Text>
            {adresa(v).map((r, i) => <Text key={i} style={st.radek}>{r}</Text>)}
            {v.ico ? <Text style={st.radek}>IČO: {v.ico}</Text> : null}
            {v.dic ? <Text style={st.radek}>DIČ: {v.dic}</Text> : null}
            {v.email ? <Text style={st.radek}>{v.email}</Text> : null}
            {v.telefon ? <Text style={st.radek}>{v.telefon}</Text> : null}
            {v.web ? <Text style={st.radek}>{v.web}</Text> : null}
          </View>
          <View style={st.box}>
            <Text style={st.boxNadpis}>Odběratel</Text>
            <Text style={st.jmeno}>{o.jmeno}</Text>
            {adresa(o).map((r, i) => <Text key={i} style={st.radek}>{r}</Text>)}
            {o.ico ? <Text style={st.radek}>IČO: {o.ico}</Text> : null}
            {o.dic ? <Text style={st.radek}>DIČ: {o.dic}</Text> : null}
          </View>
        </View>

        <View style={st.platba}>
          <View style={{ flex: 1 }}>
            {v.ucet ? <View style={st.kv}><Text style={st.k}>Číslo účtu</Text><Text style={st.v}>{v.ucet}</Text></View> : null}
            {v.iban ? <View style={st.kv}><Text style={st.k}>IBAN</Text><Text style={st.v}>{v.iban}</Text></View> : null}
            {v.swift ? <View style={st.kv}><Text style={st.k}>SWIFT</Text><Text style={st.v}>{v.swift}</Text></View> : null}
            <View style={st.kv}><Text style={st.k}>Variabilní symbol</Text><Text style={st.v}>{d.vs}</Text></View>
            <View style={st.kv}><Text style={st.k}>Způsob úhrady</Text><Text style={st.v}>{d.zpusob_platby}</Text></View>
          </View>
          <View style={{ flex: 1 }}>
            <View style={st.kv}><Text style={st.k}>Datum vystavení</Text><Text style={st.v}>{fDat(d.datum_vystaveni)}</Text></View>
            <View style={st.kv}><Text style={st.k}>{d.typ === "nabidka" ? "Platnost do" : "Datum splatnosti"}</Text><Text style={st.v}>{fDat(d.datum_splatnosti)}</Text></View>
          </View>
        </View>

        <View style={st.thead}>
          <Text style={st.cNazev}>Položka</Text><Text style={st.cMn}>Množství</Text><Text style={st.cJ}>Jedn.</Text>
          <Text style={st.cCena}>Cena / jedn.</Text><Text style={st.cCelkem}>Celkem</Text>
        </View>
        {polozky.map((p, i) => (
          <View key={i} style={st.trow} wrap={false}>
            <View style={st.cNazev}><Text>{p.nazev}</Text>{p.popis ? <Text style={st.popis}>{p.popis}</Text> : null}</View>
            <Text style={st.cMn}>{fMn(p.mnozstvi)}</Text><Text style={st.cJ}>{p.jednotka}</Text>
            <Text style={st.cCena}>{fKc(p.cena_jednotka, d.mena)}</Text><Text style={st.cCelkem}>{fKc(p.celkem, d.mena)}</Text>
          </View>
        ))}

        <View style={st.soucet} wrap={false}>
          <Text style={st.soucetT}>{d.typ === "zaloha" ? "Záloha k úhradě" : d.typ === "nabidka" ? "Celkem" : "Celkem k úhradě"}</Text>
          <Text style={st.soucetC}>{fKc(d.castka, d.mena)}</Text>
        </View>
        {v.text_dph ? <Text style={st.dph}>{v.text_dph}</Text> : null}
        {d.poznamka ? <Text style={st.poznamka}>{d.poznamka}</Text> : null}

        <View style={st.dole} wrap={false}>
          <View style={st.qrBox}>{qr ? <><Image src={qr} style={st.qr} /><Text style={st.qrT}>QR platba</Text></> : <View />}</View>
          {obr.razitko ? <Image src={obr.razitko} style={vepsat(obr.razitko, 170, 90)} /> : <View />}
        </View>

        {v.paticka ? <Text style={st.paticka} fixed>{v.paticka}</Text> : null}
      </Page>
    </Document>
  )
}

export async function vytvorPdf(d: PdfDoklad, polozky: PdfPolozka[], obr: PdfObrazky = {}): Promise<Buffer> {
  const qr = await qrDataUrl(d)
  return renderToBuffer(<FakturaDoc d={d} polozky={polozky} qr={qr} obr={obr} />)
}
