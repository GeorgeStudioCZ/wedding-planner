import FakturaSeznam from "@/components/FakturaSeznam"

export default function Page() {
  return <FakturaSeznam typ="nabidka" titulek="Cenové nabídky" popis="Nabídky s vlastní číselnou řadou" nova="/fakturace/nova?typ=nabidka" />
}
