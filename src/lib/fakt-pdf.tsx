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
  datum_vystaveni: string; datum_splatnosti: string; zpusob_platby: string; zpusob_doruceni?: string | null; poznamka: string | null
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

const C = { ink: "#111111", muted: "#555555", dots: "#333333", grey: "#999999", band: "#d4eef6", bandInk: "#173a5e" }
const st = StyleSheet.create({
  page: { fontFamily: "Roboto", fontSize: 9, color: C.ink, paddingTop: 30, paddingHorizontal: 44, paddingBottom: 80 },
  horni: { flexDirection: "row" },
  levy: { width: "50%", paddingRight: 14, borderRightWidth: 1, borderRightStyle: "dotted", borderRightColor: C.dots },
  pravy: { width: "50%", paddingLeft: 36 },
  tecky: { borderBottomWidth: 1, borderBottomStyle: "dotted", borderBottomColor: C.dots },
  nadpis: { fontSize: 8, fontWeight: 700, marginBottom: 3 },
  jmeno: { fontSize: 10.5, marginBottom: 4 },
  titulek: { fontSize: 21, marginBottom: 20 },
  dodavatel: { flexDirection: "row", justifyContent: "space-between", minHeight: 122 },
  registr: { fontSize: 7, color: C.muted, marginTop: 6, marginBottom: 14 },
  thead: { flexDirection: "row", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 9, borderBottomWidth: 1.6, borderBottomColor: C.ink, fontSize: 8.5 },
  trow: { flexDirection: "row", paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 0.8, borderBottomColor: C.grey, alignItems: "center", fontSize: 8.5 },
  posledni: { borderBottomWidth: 1.6, borderBottomColor: C.ink },
  cNazev: { flex: 1, paddingRight: 8 }, cMn: { width: 56, textAlign: "right" }, cJ: { width: 58, textAlign: "center" },
  cCena: { width: 72, textAlign: "right" }, cCelkem: { width: 72, textAlign: "right" },
  celkemT: { fontSize: 12, fontWeight: 700 }, celkemC: { fontSize: 13, fontWeight: 700 },
  stred: { flexDirection: "row", marginTop: 4 },
  qrRam: { width: 104, borderWidth: 1, borderColor: "#bbbbbb", alignItems: "center", paddingTop: 4, paddingBottom: 6 },
  qr: { width: 90, height: 90 }, qrT: { fontSize: 8, fontWeight: 700, marginBottom: 2 },
  pas: { flexDirection: "row", backgroundColor: C.band, color: C.bandInk, paddingVertical: 9, paddingHorizontal: 10, flex: 1 },
  pasK: { fontSize: 7.5 }, pasV: { fontSize: 10.5, fontWeight: 700 },
  paticka: { position: "absolute", left: 44, right: 44, bottom: 24 },
  patickaRadek: { flexDirection: "row", justifyContent: "space-between", paddingBottom: 5, fontSize: 8.5 },
  strana: { textAlign: "right", fontSize: 7, color: C.muted, marginTop: 8 },
})

function adresa(o: { ulice?: string | null; mesto?: string | null; psc?: string | null }) {
  const radek2 = [o.psc, o.mesto].filter(Boolean).join(" ")
  return [o.ulice, radek2].filter(Boolean) as string[]
}

// QR platba (český standard SPD)
async function qrDataUrl(d: PdfDoklad): Promise<string | null> {
  const iban = d.vystavovatel.iban
  if (!iban || d.typ === "nabidka" || !/převod/i.test(d.zpusob_platby)) return null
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
  const datumSpl = d.typ === "nabidka" ? "Platnost do" : "Datum splatnosti"
  const castkaT = d.typ === "nabidka" ? "Celková částka" : "Částka k uhrazení"
  const pas = [
    ...(d.typ === "nabidka" ? [] : [["Číslo účtu", v.ucet ?? ""], ["Variabilní symbol", d.vs]]),
    [datumSpl, fDat(d.datum_splatnosti)],
    [castkaT, fKc(d.castka, d.mena)],
  ]
  return (
    <Document title={`${TITULEK[d.typ]} ${d.cislo}`} author={jmenoVyst} language="cs">
      <Page size="A4" style={st.page}>
        {/* Hlavička: vlevo dodavatel s logem, vpravo číslo a odběratel */}
        <View style={st.horni}>
          <View style={st.levy}>
            <View style={st.tecky}>
              <View style={st.dodavatel}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={st.nadpis}>DODAVATEL:</Text>
                  <Text style={st.jmeno}>{jmenoVyst}</Text>
                  {adresa(v).map((r, i) => <Text key={i}>{r}</Text>)}
                  <Text>Česká republika</Text>
                  {v.ico ? <Text style={{ marginTop: 12 }}>IČ: {v.ico}</Text> : null}
                  {v.dic ? <Text>DIČ: {v.dic}</Text> : null}
                </View>
                {obr.logo ? <Image src={obr.logo} style={vepsat(obr.logo, 108, 108)} /> : null}
              </View>
              {v.paticka ? <Text style={st.registr}>{v.paticka}</Text> : <View style={{ height: 14 }} />}
            </View>
          </View>
          <View style={st.pravy}>
            <View style={[st.tecky, { minHeight: 70 }]}><Text style={st.titulek}>{TITULEK[d.typ]} {d.cislo}</Text></View>
            <Text style={[st.nadpis, { marginTop: 14 }]}>ODBĚRATEL:</Text>
            <Text style={[st.jmeno, { marginTop: 4 }]}>{o.jmeno}</Text>
            {adresa(o).map((r, i) => <Text key={i}>{r}</Text>)}
            <Text>Česká republika</Text>
          </View>
        </View>

        <View style={[st.horni, st.tecky]}>
          <View style={[st.levy, { paddingTop: 22, paddingBottom: 14 }]}>
            {d.typ !== "nabidka" && v.ucet ? <Text>MONETA | {v.nazev}: {v.ucet}</Text> : null}
            {d.typ !== "nabidka" ? <Text>Variabilní symbol: {d.vs}</Text> : null}
            {d.typ !== "nabidka" && v.iban ? <Text>IBAN: {v.iban}  SWIFT: {v.swift}</Text> : null}
            {d.typ !== "nabidka" ? <Text style={{ marginTop: 6 }}>Způsob úhrady: {d.zpusob_platby}</Text> : null}
            {d.zpusob_doruceni ? <Text>Způsob doručení: {d.zpusob_doruceni}</Text> : null}
          </View>
          <View style={st.pravy}>
            <View style={[st.tecky, { height: 14 }]} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: 12, paddingBottom: 14 }}>
              <View>
                {o.ico ? <Text>IČ: {o.ico}</Text> : null}
                {o.dic ? <Text>DIČ: {o.dic}</Text> : null}
              </View>
              <View>
                <Text>Datum vystavení: {fDat(d.datum_vystaveni)}</Text>
                <Text>{datumSpl}: {fDat(d.datum_splatnosti)}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Položky */}
        <View style={st.thead}>
          <Text style={st.cNazev}>Název položky a popis</Text><Text style={st.cMn}>Množství</Text><Text style={st.cJ}>Jednotka</Text>
          <Text style={st.cCena}>Cena položky</Text><Text style={st.cCelkem}>Celkem</Text>
        </View>
        {polozky.map((p, i) => (
          <View key={i} style={i === polozky.length - 1 ? [st.trow, st.posledni] : st.trow} wrap={false}>
            <View style={st.cNazev}><Text>{p.nazev}</Text>{p.popis ? <Text>{p.popis}</Text> : null}</View>
            <Text style={st.cMn}>{fMn(p.mnozstvi)}</Text><Text style={st.cJ}>{p.jednotka}</Text>
            <Text style={st.cCena}>{fKc(p.cena_jednotka, d.mena)}</Text><Text style={st.cCelkem}>{fKc(p.celkem, d.mena)}</Text>
          </View>
        ))}

        {/* Poznámka, celkem, razítko, QR */}
        <View wrap={false}>
          <View style={st.stred}>
            <View style={[st.levy, { paddingTop: 10, paddingLeft: 16, justifyContent: "space-between" }]}>
              <View>
                <Text style={{ fontSize: 8 }}>Poznámka: {v.text_dph}</Text>
                {d.poznamka ? <Text style={{ fontSize: 8, marginTop: 4 }}>{d.poznamka}</Text> : null}
              </View>
            </View>
            <View style={{ width: "50%", paddingLeft: 16 }}>
              <View style={[st.tecky, { flexDirection: "row", justifyContent: "space-between", paddingVertical: 12, paddingLeft: 30, paddingRight: 16 }]}>
                <Text style={st.celkemT}>{d.typ === "zaloha" ? "Záloha celkem:" : "Celkem:"}</Text>
                <Text style={st.celkemC}>{fKc(d.castka, d.mena)}</Text>
              </View>
              <View style={{ minHeight: 100, paddingTop: 10 }}>
                <Text style={{ fontSize: 7, color: C.muted }}>Podpis a razítko:</Text>
                {obr.razitko ? <View style={{ alignItems: "center", marginTop: 2 }}><Image src={obr.razitko} style={vepsat(obr.razitko, 165, 85)} /></View> : null}
              </View>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 6 }}>
            {qr ? <View style={st.qrRam}><Text style={st.qrT}>QR Platba</Text><Image src={qr} style={st.qr} /></View> : null}
            <View style={st.pas}>
              {pas.map(([k, h]) => (
                <View key={k} style={{ flex: 1, paddingLeft: 6 }}><Text style={st.pasK}>{k}</Text><Text style={st.pasV}>{h}</Text></View>
              ))}
            </View>
          </View>
        </View>

        {/* Patička */}
        <View style={st.paticka} fixed>
          <View style={[st.patickaRadek, st.tecky]}>
            <Text><Text style={{ fontWeight: 700 }}>Vystavil: </Text>{jmenoVyst}</Text>
            <Text>{v.telefon}</Text>
            <Text>{[v.email, v.web].filter(Boolean).join("  |  ")}</Text>
          </View>
          <Text style={st.strana} render={({ pageNumber, totalPages }) => `Strana ${pageNumber}/${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}

export async function vytvorPdf(d: PdfDoklad, polozky: PdfPolozka[], obr: PdfObrazky = {}): Promise<Buffer> {
  const qr = await qrDataUrl(d)
  return renderToBuffer(<FakturaDoc d={d} polozky={polozky} qr={qr} obr={obr} />)
}
