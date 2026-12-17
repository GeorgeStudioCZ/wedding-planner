import FakturaSeznam from "@/components/FakturaSeznam"

export default function Page() {
  return <FakturaSeznam typ="zaloha" titulek="Zálohové faktury" popis="Zálohy vystavené z CRM" nova="/fakturace/nova?typ=zaloha" />
}
