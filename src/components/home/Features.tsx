import { Section, Head, Mark, Reveal, Avatars } from "../ui";
import { claims } from "@/lib/content";
const chip = (t: string, c: string) => <span key={t} className={`rounded-full border border-line px-2.5 py-1 text-xs ${c}`}>{t}</span>;
const cards = [
  { cls: "lg:row-span-2 bg-tint-blue", g: "|", gc: "bg-primary text-white", t: "Inline editing", d: "Click any cell to edit values directly in place.",
    x: (<div className="mt-auto rounded-xl border border-line bg-white p-4 text-xs"><div className="mb-3 flex justify-between text-muted"><span>CELL B3</span><span>EDITING</span></div>
      <div className="grid grid-cols-2 border border-line"><div className="border-b border-r border-line bg-warm px-3 py-2.5 text-muted">Client</div><div className="border-b border-line bg-warm px-3 py-2.5 text-muted">Record</div>
        <div className="border-r border-line px-3 py-3">Kestrel</div><div className="px-3 py-3 ring-2 ring-inset ring-primary">Billing_We<span className="ml-0.5 inline-block h-3.5 w-0.5 animate-blink bg-primary align-middle" /></div></div></div>) },
  { cls: "lg:col-span-2 bg-tint-yellow", g: "~", gc: "bg-yellow", t: "Sorting and filtering", d: "Slice rows by status, owner, or range without formula syntax.",
    x: <div className="flex flex-wrap gap-2 self-start rounded-xl border border-line bg-white p-3">{chip("Status: Active", "bg-tint-blue text-tint-blue-text")}{chip("Owner: Riya", "bg-tint-pink text-tint-pink-text")}{chip("Amount > $5k", "bg-warm")}</div>, row: true },
  { cls: "bg-tint-pink", g: "<>", gc: "bg-pink", t: "Import / export", d: "Drop in a CSV or export clean JSON in one click." },
  { cls: "bg-tint-blue", g: "@", gc: "bg-primary text-white", t: "Role-based access", d: "Decide who can edit schemas, rows, or read only.", x: <div className="flex flex-col items-end gap-1.5 text-xs text-muted"><Avatars size="h-7 w-7" />Admin / Editor / Viewer</div>, row: true },
  { cls: "bg-tint-yellow", g: "#", gc: "bg-yellow", t: "Fast large tables", d: claims.perf, x: <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs"><i className="h-4 w-4 rounded-full border-[3px] border-line border-t-primary" />{claims.fps}</span>, row: true },
  { cls: "lg:col-span-2 bg-tint-pink", g: "*", gc: "bg-pink", t: "Auto-save", d: "Every cell update syncs immediately with full history.", x: <span className="inline-flex items-center gap-2.5 self-start rounded-full border border-line bg-white px-4 py-2 text-xs"><i className="flex h-3.5 w-3.5 overflow-hidden rounded-full border border-ink"><b className="h-full w-1/2 bg-ink" /></i>saved just now</span>, row: true },
];
export default function Features() {
  return (
    <Section id="features">
      <Head tag="04 / FEATURES">Only what a data team <Mark>needs.</Mark></Head>
      <div className="grid items-stretch gap-6 lg:grid-cols-3">{cards.map((c, i) => (
        <Reveal key={c.t} delay={i * 0.05} className={`flex flex-col gap-6 rounded-xl border border-line p-7 ${c.cls}`}>
          <div className={`flex ${c.row ? "flex-wrap items-start justify-between gap-5" : "flex-col gap-5"}`}>
            <div className="flex flex-col gap-4"><span aria-hidden className={`flex h-10 w-10 items-center justify-center rounded-full border border-ink/10 text-xs ${c.gc}`}>{c.g}</span>
              <div className="flex flex-col gap-2"><h3 className="font-display text-[22px] font-semibold leading-7">{c.t}</h3><p className="text-[13px] leading-5 text-muted">{c.d}</p></div></div>
            {c.row && c.x}</div>
          {!c.row && c.x}</Reveal>))}</div>
    </Section>
  );
}
