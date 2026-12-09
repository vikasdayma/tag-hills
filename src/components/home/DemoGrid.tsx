"use client";
import { useMemo, useState } from "react";
import { Section, Head, Mark, Badge, Avatars, Reveal } from "../ui";
const cols = ["Client", "Status", "Owner", "Category", "Amount", "Updated"] as const;
const seed: string[][] = [["Northstar Logistics","Active","Aman K.","Enterprise","$18,400","4m ago"],["Kestrel Robotics","Pending","Dev M.","Hardware","$9,250","Just now"],["Verve Health","Review","Riya S.","SaaS / Seat","$14,800","11m ago"],["Boreal Studio","Active","Aman K.","Retainer","$6,500","29m ago"],["Harborline Pay","Active","Riya S.","FinTech","$24,000","1h ago"],["Loomis Freight","Pending","Dev M.","Operations","$11,300","2h ago"],["Solstice Energy","Review","Aman K.","Analytics","$15,900","3h ago"]];
const dot: Record<string, string> = { Active: "bg-primary", Pending: "bg-yellow", Review: "bg-pink" };
const filters = ["All", "Active", "Pending", "Review"];
// "row-col": class. Row aur col 0 se shuru hote hain.
const tint: Record<string, string> = {
  "0-4": "bg-tint-blue",    // Northstar ka Amount
  "3-3": "bg-tint-yellow",  // Boreal ki Category
  "4-2": "bg-tint-pink",
  "2-0": "bg-primary text-white", // strong blue cell
};
export default function DemoGrid() {
  const [rows, setRows] = useState(seed);
  const [q, setQ] = useState(""); const [f, setF] = useState(0);
  const [sort, setSort] = useState<{ c: number; dir: 1 | -1 } | null>(null);
  const [sel, setSel] = useState<[number, number] | null>(null); const [edit, setEdit] = useState<[number, number] | null>(null);
  const [edited, setEdited] = useState<string | null>("1-4"); const [saved, setSaved] = useState("saved just now");
  const view = useMemo(() => {
    let v = rows.map((r, i) => ({ r, i })).filter(({ r }) => (f === 0 || r[1] === filters[f]) && r.join(" ").toLowerCase().includes(q.toLowerCase()));
    if (sort) v = [...v].sort((a, b) => a.r[sort.c].localeCompare(b.r[sort.c], undefined, { numeric: true }) * sort.dir);
    return v;
  }, [rows, q, f, sort]);
  const commit = (i: number, c: number, val: string) => { setRows((p) => p.map((r, ri) => (ri === i ? r.map((x, ci) => (ci === c ? val : x)) : r))); setEdited(`${i}-${c}`); setSaved("saved just now"); setEdit(null); };
  const exportCsv = () => { const csv = [cols.join(","), ...view.map(({ r }) => r.map((x) => `"${x}"`).join(","))].join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "Cellmate-demo.csv"; a.click(); };
  const btn = "rounded-lg border border-line bg-white px-3 py-1.5 text-xs transition-colors hover:bg-warm";
  return (
    <Section id="demo">
      <div aria-hidden className="absolute -right-64 top-36 h-[520px] w-[520px] rounded-full border border-line bg-tint-blue" />
      <div className="relative z-10 flex items-end justify-between gap-8">
        <Head tag="02 / LIVE DEMO">Go on, <Mark>break it.</Mark></Head>
        <Badge id="demoBadge" text="CLICK ANY CELL * EDIT LIVE *" className="hidden -rotate-6 md:flex" />
      </div>
      <Reveal className="relative z-10 rounded-xl border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-t-xl border-b border-line bg-warm px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${rows.length} records...`} aria-label="Search records" className="w-56 rounded-lg border border-line bg-white px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-primary" />
            <button onClick={() => setF((f + 1) % 4)} className={btn}>Filter: {filters[f]}</button>
            <button onClick={() => setSort(sort ? { c: sort.c, dir: sort.dir === 1 ? -1 : 1 } : { c: 0, dir: 1 })} className={btn}>Sort {sort ? (sort.dir === 1 ? "A-Z" : "Z-A") : ""}</button>
          </div>
          <div className="flex items-center gap-4"><Avatars /><button onClick={exportCsv} className={btn}>Export CSV</button></div>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead><tr className="h-11 border-b border-line bg-warm text-muted">{cols.map((c, ci) => (
            <th key={c} className="border-r border-line last:border-0"><button onClick={() => setSort({ c: ci, dir: sort?.c === ci && sort.dir === 1 ? -1 : 1 })} className="h-11 w-full px-4 font-medium hover:text-ink" style={{ textAlign: ci === 4 ? "right" : "left" }}>{c}{sort?.c === ci ? (sort.dir === 1 ? " ↑" : " ↓") : ""}</button></th>))}</tr></thead>
          <tbody className="divide-y divide-line">{view.map(({ r, i }) => (
            <tr key={i} className="h-12">{r.map((c, ci) => {
              const isSel = sel?.[0] === i && sel?.[1] === ci, isEdit = edit?.[0] === i && edit?.[1] === ci;
              return (<td key={ci} onClick={() => setSel([i, ci])} onDoubleClick={() => setEdit([i, ci])} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setEdit([i, ci])}
                className={`relative border-r border-line px-4 last:border-0 ${ci === 4 ? "text-right tabular-nums" : ""} ${ci > 1 && ci !== 4 ? "text-muted" : ""} ${isSel ? "ring-2 ring-inset ring-primary" : ""} ${edited === `${i}-${ci}` ? "bg-tint-yellow" : tint[`${i}-${ci}`] ?? ""}`}>
                {isEdit ? <input autoFocus defaultValue={c} onBlur={(e) => commit(i, ci, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") commit(i, ci, (e.target as HTMLInputElement).value); if (e.key === "Escape") setEdit(null); }} className="w-full bg-transparent outline-none" />
                  : ci === 1 ? <span className="inline-flex items-center gap-2 text-ink"><span className={`h-2.5 w-2.5 rounded-full ${dot[c] ?? "bg-muted"}`} />{c}</span> : c}</td>);})}</tr>))}
            {!view.length && <tr><td colSpan={6} className="h-24 text-center text-muted">No records match. Clear the search or change the filter.</td></tr>}</tbody>
        </table></div>
        <div className="flex items-center justify-between rounded-b-xl border-t border-line bg-warm px-5 py-3 text-xs text-muted"><span className="inline-flex items-center gap-2.5"><i className="h-2 w-2 rounded-full bg-muted" />{view.length} rows * {saved}</span><span>Read / Write: Team</span></div>
      </Reveal>
      <div className="relative z-10 flex flex-wrap gap-x-14 gap-y-4 pl-2 text-xs">{[["1", "Double-click to edit", "bg-tint-yellow"], ["2", "Sort any column", "bg-tint-blue"], ["3", "Filter in one click", "bg-tint-pink"]].map(([n, t, b]) => (
        <span key={n} className="inline-flex items-center gap-2.5"><i className={`flex h-6 w-6 items-center justify-center rounded-full border border-line not-italic ${b}`}>{n}</i>{t}</span>))}</div>
    </Section>
  );
}
