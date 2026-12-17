import FakturaSeznam from "@/components/FakturaSeznam"

export default function Page() {
  return <FakturaSeznam typ="faktura" titulek="Vystavené faktury" popis="Faktury napříč projekty, filtry podle projektu a stavu" nova="/fakturace/nova?typ=faktura" />
}
