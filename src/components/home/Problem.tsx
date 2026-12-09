import { Section, Head, Mark, Reveal, Badge } from "../ui";
const Row = ({ c, cls = "" }: { c: string[]; cls?: string }) => (<div className={`grid grid-cols-4 border-b border-line text-xs last:border-0 ${cls}`}>{c.map((x, i) => <div key={i} className={`border-r border-line px-3 py-2.5 last:border-0 ${x === "#REF!" ? "bg-pink" : ""}`}>{x}</div>)}</div>);
const Dots = ({ order, label }: { order: string[]; label: string }) => (<div className="mt-5 flex h-14 items-center gap-3 text-xs text-muted"><span>{label}</span><div className="flex gap-2.5">{order.map((c, i) => <i key={i} className={`h-6 w-6 rounded-full border border-white ${c}`} />)}</div></div>);
const List = ({ items, ok }: { items: string[]; ok?: boolean }) => (<ul className="flex flex-col gap-3.5 border-t border-line pt-4">{items.map((t) => (<li key={t} className="flex items-center gap-3 text-[15px]"><span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${ok ? "bg-primary text-white" : "border border-line bg-white"}`}>{ok ? "✓" : "×"}</span>{t}</li>))}</ul>);
export default function Problem() {
  return (
    <Section>
      <Head tag="03 / WHY">Spreadsheets <Mark bg="bg-pink" rot="rotate-2">break.</Mark> Grids shouldn&apos;t.</Head>
      <Reveal className="relative grid gap-10 lg:grid-cols-2">
        <Badge id="baBadge" text="BEFORE * AFTER *" className="absolute left-1/2 top-1/2 z-30 hidden -translate-x-1/2 -translate-y-1/2 lg:flex" />
        <section className="flex flex-col gap-8 rounded-xl border border-line bg-before p-8">
          <div className="flex items-center justify-between text-xs"><span className="rounded-full border border-line bg-white px-3 py-1">Before</span><span className="text-muted">final_v4_FIXED_copy.xlsx</span></div>
          <div className="rounded-xl border border-line bg-white p-4"><div className="border border-line">
            <Row c={["Client", "Owner", "Amount", "Total"]} cls="bg-warm text-muted" /><Row c={["Northstar Logistics Q4", "Aman", "$18,400", "$18,400"]} />
            <Row c={["Northstar Lo...", "Aman", "$18,400", "$18,400"]} cls="bg-warm text-muted line-through" /><Row c={["Kestrel Robotics", "Dev??", "$9,250", "#REF!"]} /><Row c={["Verve Health", "Riya", "$14,800", "TBD"]} /></div>
            <Dots label="Tags:" order={["bg-primary", "bg-yellow", "bg-pink", "bg-primary", "bg-yellow", "bg-pink"]} /></div>
          <List items={["Files scattered everywhere", "Anyone can edit anything", "No record of changes"]} />
        </section>
        <section className="flex flex-col gap-8 rounded-xl border border-line bg-tint-blue p-8">
          <div className="flex items-center justify-between text-xs"><span className="rounded-full bg-primary px-3 py-1 text-white">After</span><span className="text-tint-blue-text">app.example.com/records</span></div>
          <div className="rounded-xl border border-line bg-white p-4"><div className="border border-line">
            <Row c={["Client", "Owner", "Amount", "Total"]} cls="bg-warm text-muted" /><Row c={["Northstar Lo...", "Aman K.", "$18,400", "$18,400"]} /><Row c={["Kestrel Robo...", "Dev M.", "$9,250", "$9,250"]} /><Row c={["Verve Health", "Riya S.", "$14,800", "$14,800"]} /><Row c={["Boreal Studio", "Aman K.", "$6,500", "$6,500"]} /></div>
            <Dots label="Sorted:" order={["bg-primary", "bg-primary", "bg-yellow", "bg-yellow", "bg-pink", "bg-pink"]} /></div>
          <List ok items={["One source of truth", "Roles decide who edits", "Every change saved"]} />
        </section>
      </Reveal>
    </Section>
  );
}
