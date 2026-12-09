import { links } from "@/lib/content";
export default function CTA() {
  return (
    <div className="flex flex-col bg-warm">
      <section className="blue-grid relative flex items-center overflow-hidden py-28">
        <div aria-hidden className="absolute -bottom-36 -left-32 h-72 w-72 rounded-full bg-yellow" /><div aria-hidden className="absolute -right-36 -top-40 h-80 w-80 rounded-full bg-pink" />
        <div className="relative z-10 mx-auto flex w-full max-w-[1328px] flex-col justify-between gap-12 px-6 md:px-14 lg:flex-row lg:items-center">
          <div className="flex max-w-[640px] flex-col items-start gap-4">
            <span className="border border-white/40 bg-primary px-2.5 py-1 text-xs text-white">08 / TRY IT</span>
            <h2 className="font-display text-5xl font-bold leading-[1.05] tracking-[-0.03em] text-white lg:text-[72px]">Want to see it move?</h2></div>
          <div className="flex flex-wrap items-center gap-8">
            <a href={links.demo} className="flex h-48 w-48 items-center justify-center rounded-full bg-white p-6 text-center text-sm font-medium transition-colors hover:bg-tint-yellow focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary">View live<br />demo -&gt;</a>
            <a href={links.github} className="flex h-28 w-28 items-center justify-center rounded-full border border-white bg-primary text-sm font-medium text-white transition-colors hover:bg-primary-hover">GitHub</a></div></div>
      </section>
      <footer className="grid grid-cols-2 border-b border-t border-line text-xs md:grid-cols-6">
        <div className="flex items-center gap-2.5 border-r border-line bg-white px-6 py-5"><span className="grid h-4 w-4 grid-cols-2 gap-0.5 rounded-sm bg-primary p-0.5" aria-hidden><i className="bg-white" /><i className="bg-white/60" /><i className="bg-white/60" /><i className="bg-white" /></span><b className="text-lg font-semibold">Cellmate</b></div>
        {[[links.emailText, links.email], ["LinkedIn", links.linkedin], ["GitHub", links.github], ["Fiverr", links.fiverr]].map(([t, h]) => <a key={t} href={h} className="flex items-center border-r border-line px-6 py-5 text-muted transition-colors hover:bg-white hover:text-ink">{t}</a>)}
        <div className="flex items-center justify-end bg-white px-6 py-5">Built by Vikas</div>
      </footer>
    </div>
  );
}
