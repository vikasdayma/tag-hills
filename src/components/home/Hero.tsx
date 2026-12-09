"use client";
import { Cursor } from "../ui";
import { links } from "@/lib/content";
const rows = [["TH-101","Customer_Onboarding","Aman K.","Synced","2m ago"],["TH-102","Billing_Webho","Riya S.","Review","Editing"],["TH-103","Partner_API_Keys","Dev M.","Locked","18m ago"],["TH-104","Enterprise_Renewals","Aman K.","Urgent","1h ago"],["TH-105","SOC2_Audit_Log","Riya S.","Synced","3h ago"],["TH-106","Feature_Flags_Prod","Dev M.","Draft","5h ago"]];
const pill: Record<string, string> = { Synced: "bg-tint-blue text-tint-blue-text", Locked: "bg-tint-blue text-tint-blue-text", Review: "bg-tint-pink text-tint-pink-text", Urgent: "bg-tint-pink text-tint-pink-text", Draft: "bg-tint-pink text-tint-pink-text" };
const Handles = () => (<>{["-left-1 -top-1", "-right-1 -top-1", "-bottom-1 -left-1", "-bottom-1 -right-1"].map((p) => <span key={p} aria-hidden className={`absolute h-2 w-2 border border-brand bg-white ${p}`} />)}</>);
const tint: Record<string, string> = { "3-2": "bg-yellow", "0-1": "bg-tint-blue", "4-2": "bg-tint-pink" };
export default function Hero() {
  return (
    <div className="relative flex max-h-[800px] flex-col overflow-hidden bg-warm">
      <header className="z-20 flex h-[52px] shrink-0 border-b border-line bg-white">
        <div className="w-11 shrink-0 border-r border-line bg-warm" />
        <div className="flex flex-1 items-center justify-between px-4 md:px-7">
          <a href="#" className="flex items-center gap-2.5">
            <span className="grid h-5 w-5 grid-cols-2 gap-0.5 rounded-md bg-brand p-0.5" aria-hidden><i className="bg-white" /><i className="bg-white/60" /><i className="bg-white/60" /><i className="bg-white" /></span>
            <span className="text-lg font-semibold">Cellmate</span></a>
          <nav className="flex items-center gap-4 text-xs text-subtle md:gap-7">
            <a href="#features" className="hidden hover:text-ink sm:block">Features</a><a href="#stack" className="hidden hover:text-ink sm:block">Stack</a>
            <a href={links.github} className="hover:text-ink">GitHub</a>
            <a href={links.demo} className="rounded-md border border-line bg-tint-blue px-2.5 py-1 text-brand hover:underline">Demo</a></nav>
        </div>
      </header>
      <div className="z-20 hidden h-8 shrink-0 border-b border-line bg-warm md:flex" aria-hidden>
        <div className="w-11 shrink-0 border-r border-line" />
        {"ABCDEFGHIJKL".split("").map((l) => <div key={l} className="flex w-[116px] shrink-0 items-center justify-center border-r border-line text-xs text-subtle">{l}</div>)}
      </div>
      <div className="sheet-grid relative flex flex-1">
        <aside className="z-10 hidden w-11 shrink-0 flex-col border-r border-line bg-warm md:flex" aria-hidden>
          {Array.from({ length: 15 }, (_, i) => <div key={i} className={`flex h-[52px] items-center justify-center border-b border-line text-xs ${i === 5 ? "bg-tint-blue text-brand" : "text-subtle"}`}>{i + 1}</div>)}
        </aside>
        <div className="relative flex flex-1 flex-col gap-12 overflow-hidden px-6 pt-16 lg:flex-row lg:pl-14 lg:pr-0 lg:pt-24">
          <section className="relative z-10 flex w-full max-w-[660px] shrink-0 flex-col items-start gap-6">
            <span className="border border-line bg-white px-3 py-3.5 text-xs text-subtle">Cellmate / v1.0</span>
            <h1 className="font-display text-5xl font-bold leading-[1.08] tracking-[-0.03em] lg:text-[68px]">
              <span className="block">Spreadsheets,</span>
              <span className="mt-1 inline-flex flex-wrap items-baseline gap-x-3"><span>without the</span>
                <span className="relative inline-flex items-center border-2 border-brand bg-yellow px-3 py-0.5 leading-none">mess.
                  <span aria-hidden className="ml-1.5 inline-block h-10 w-1 animate-blink bg-brand lg:h-14" /><Handles /></span></span>
            </h1>
            <p className="max-w-[520px] border border-line bg-white px-3.5 py-2.5 text-[13px] leading-5 text-subtle">A fast, typed data grid for teams to view, edit, and filter structured records without breaking formulas.</p>
            <div className="flex items-center gap-7">
              <a href={links.demo} className="rounded-lg bg-brand px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-brand-hover">View live demo</a>
              <a href={links.github} className="bg-warm px-2 py-2 text-sm hover:text-brand">GitHub -&gt;</a></div>
          </section>
          <section aria-label="Live data grid preview" className="relative z-10 mb-12 hidden min-w-[720px] shrink-0 self-start border-y border-l border-line bg-white md:block lg:mt-12">
            <div className="flex h-11 items-center justify-between border-b border-line bg-warm px-4 text-xs"><span><b className="font-medium">team_records.csv</b> <span className="ml-3 text-subtle">6 / 1,248 rows</span></span><span className="text-subtle">Filter: Active</span></div>
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <thead><tr className="h-11 border-b border-line bg-warm text-subtle">{["ID", "Record", "Owner", "Status", "Updated"].map((h, i) => <th key={h} className={`px-3 font-medium ${i < 4 ? "border-r border-line" : ""} ${["w-[76px]", "w-[184px]", "w-[104px]", "w-[110px]", ""][i]}`}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">{rows.map((r, ri) => (
                <tr key={r[0]} className="h-[52px]">{r.map((c, ci) => (
                  <td key={ci} className={`px-3 ${ci < 4 ? "border-r border-line" : ""} ${ci === 0 || ci === 4 ? "text-subtle" : ""} ${ri === 1 && ci === 1 ? "relative bg-white ring-2 ring-inset ring-brand" : ""} ${tint[`${ri}-${ci}`] ?? ""}`}>
                    {ci === 3 ? <span className={`rounded-full px-2 py-0.5 ${pill[c]}`}>{c}</span> : c}
                    {ri === 1 && ci === 1 && <span aria-hidden className="ml-0.5 inline-block h-3.5 w-0.5 animate-blink bg-brand align-middle" />}</td>))}</tr>))}</tbody>
            </table>
          </section>
          <Cursor name="Aman" bg="bg-brand" fill="#3B5BFF" className="left-[424px] top-24 hidden lg:block" />
          <Cursor name="Riya" bg="bg-pink" fill="#FF7AB6" className="left-[1136px] top-[348px] hidden lg:block" />
          <Cursor name="Dev" bg="bg-yellow" fill="#FFD84D" className="left-[496px] top-[568px] hidden lg:block" />
        </div>
      </div>
    </div>
  );
}
