import { Section, Head, Mark, Reveal } from "../ui";
import { stats } from "@/lib/content";
export default function Numbers() {
  const R = 74, C = 2 * Math.PI * R;
  return (
    <Section>
      <Head tag="07 / IN NUMBERS">How it <Mark>held up.</Mark></Head>
      <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">{stats.map((s, i) => (
        <Reveal key={s.cap} delay={i * 0.08} className="flex flex-col items-center gap-4">
          <div className="relative h-44 w-44"><svg viewBox="0 0 176 176" className="h-full w-full -rotate-90"><circle cx="88" cy="88" r={R} fill="#fff" stroke="#E7E5E0" strokeWidth="8" />
            <circle cx="88" cy="88" r={R} fill="none" stroke={s.c} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${C * s.pct} ${C}`} /></svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center"><b className="font-display text-4xl font-bold">{s.v}</b><span className="text-xs text-muted">{s.unit}</span></div></div>
          <span className="border border-line bg-white px-2.5 py-1 text-xs text-muted">{s.cap}</span></Reveal>))}</div>
      <div className="flex justify-between border-t border-line pt-4 text-xs text-muted"><span>From the client deployment</span><span>Cellmate / production telemetry</span></div>
    </Section>
  );
}
