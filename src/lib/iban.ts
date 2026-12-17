// České číslo účtu ("[předčíslí-]číslo/kód banky") → IBAN
export function ibanZUctu(ucet: string): string | null {
  const m = ucet.replace(/\s+/g, "").match(/^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/)
  if (!m) return null
  const [, predcisli = "", cislo, banka] = m
  const bban = banka + predcisli.padStart(6, "0") + cislo.padStart(10, "0")
  const cifry = (bban + "CZ00").split("").map(c => parseInt(c, 36)).join("")
  let zbytek = 0
  for (const c of cifry) zbytek = (zbytek * 10 + Number(c)) % 97
  return "CZ" + String(98 - zbytek).padStart(2, "0") + bban
}
