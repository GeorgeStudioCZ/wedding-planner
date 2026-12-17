import AppShell from "@/components/AppShell"

// Zástupná stránka modulu Fakturace — doplní se v další etapě
export default function FakturacePripravujeme({ titulek, popis, etapa }: { titulek: string; popis: string; etapa: string }) {
  return (
    <AppShell module="fak">
      <div style={{ padding: "24px 24px 48px", maxWidth: 1000, margin: "0 auto" }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: "var(--ink)", margin: 0 }}>{titulek}</h1>
        <p style={{ fontSize: 13, color: "var(--muted)", margin: "4px 0 20px" }}>{popis}</p>
        <div style={{ border: "1.5px dashed #d1d5db", borderRadius: 14, padding: "40px 24px", textAlign: "center", background: "var(--surface)" }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>Připravujeme</div>
          <div style={{ fontSize: 13, color: "var(--muted)", marginTop: 6 }}>{etapa}</div>
        </div>
      </div>
    </AppShell>
  )
}
