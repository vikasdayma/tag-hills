import { Section, Head, Reveal, Badge } from "../ui";
const Box = ({ children, cls = "" }: { children: React.ReactNode; cls?: string }) => <div className={`flex flex-col gap-3 rounded-xl border border-line bg-white p-4 text-xs ${cls}`}>{children}</div>;
const Cell = ({ c, cls = "" }: { c: string; cls?: string }) => <div className={`border-line px-3 py-2.5 ${cls}`}>{c}</div>;
const steps = [
  { n: "1", bg: "bg-primary text-white", t: "Import your data", d: "Drop a CSV or paste JSON to auto-detect column types.", mt: "", box: (<Box><div className="flex items-center justify-between"><span className="rounded-md border border-line bg-tint-blue px-2.5 py-1 text-tint-blue-text">records.csv</span><span className="text-primary">↓</span></div>
    <div className="grid grid-cols-2 border border-line"><Cell c="Client" cls="border-b border-r bg-warm text-muted" /><Cell c="Amount" cls="border-b bg-warm text-muted" /><Cell c="Northstar" cls="border-r" /><Cell c="$18,400" /></div></Box>) },
  { n: "2", bg: "bg-yellow", t: "Edit in the grid", d: "Update cells inline with keyboard navigation and validation.", mt: "lg:mt-28", box: (<Box><div className="flex justify-between text-muted"><span>ROW 2 / COL B</span><span className="rounded-md bg-tint-yellow px-2 py-0.5 text-ink">INLINE</span></div>
    <div className="grid grid-cols-2 border border-line"><Cell c="Kestrel" cls="border-r text-muted" /><div className="px-3 py-2.5 ring-2 ring-inset ring-primary">$9,250<span className="ml-0.5 inline-block h-3.5 w-0.5 animate-blink bg-primary align-middle" /></div></div></Box>) },
  { n: "3", bg: "bg-pink", t: "Share with your team", d: "Invite teammates with role-based column permissions.", mt: "lg:mt-8", box: (<Box cls="!flex-row items-center justify-between"><div className="flex -space-x-2">{[["A", "bg-primary text-white"], ["R", "bg-pink"], ["D", "bg-yellow"]].map(([l, c]) => <span key={l} className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-white ${c}`}>{l}</span>)}</div><span className="rounded-lg border border-line bg-tint-pink px-3 py-1.5 text-tint-pink-text">Editor ▾</span></Box>) },
];
export default function HowItWorks() {
  return (
    <Section>
      <Head tag="05 / HOW IT WORKS">Three steps, zero setup.</Head>
      <div className="relative pb-8 pt-4">
        <svg viewBox="0 0 1200 420" fill="none" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute left-0 top-6 hidden h-[420px] w-full lg:block"><path d="M70 68C220 20 290 230 480 210C670 190 740 50 960 115C1060 145 1130 120 1170 95" stroke="#14141A" strokeWidth="2" strokeDasharray="6 9" strokeLinecap="round" opacity=".35" /></svg>
        <div className="relative z-10 grid items-start gap-10 lg:grid-cols-3">{steps.map((s, i) => (
          <Reveal key={s.n} delay={i * 0.1} className={`relative flex flex-col gap-5 ${s.mt}`}>
            {s.n === "3" && <Badge id="hellBadge" text="NO SPREADSHEET HELL *" className="absolute -right-2 -top-10 z-20 hidden -rotate-6 md:flex" />}
            <div className={`flex h-16 w-16 items-center justify-center rounded-full border-2 border-white font-display text-[28px] font-bold ${s.bg}`}>{s.n}</div>
            <div className="flex flex-col gap-2 bg-warm/90 pr-4"><h3 className="text-lg font-semibold">{s.t}</h3><p className="text-[13px] leading-5 text-muted">{s.d}</p></div>{s.box}</Reveal>))}</div>
      </div>
    </Section>
  );
}
