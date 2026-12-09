"use client";
import { motion } from "framer-motion";
import { ReactNode } from "react";

export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (<motion.div className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.5, delay }}>{children}</motion.div>);
}
export const Tag = ({ children }: { children: ReactNode }) => (<span className="inline-block border border-line bg-white px-2.5 py-1 text-xs text-muted">{children}</span>);
export const Mark = ({ children, bg = "bg-yellow", rot = "-rotate-2" }: { children: ReactNode; bg?: string; rot?: string }) => (
  <span className="relative inline-block"><span aria-hidden className={`absolute -bottom-2 -left-3 -right-2 -top-1 rounded-full ${bg} ${rot}`} /><span className="relative">{children}</span></span>);
export function Head({ tag, children }: { tag: string; children: ReactNode }) {
  return (<Reveal className="flex flex-col items-start gap-3"><Tag>{tag}</Tag><h2 className="font-display text-4xl font-bold leading-[1.1] tracking-tight md:text-[56px]">{children}</h2></Reveal>);
}
export function Section({ id, children, className = "" }: { id?: string; children: ReactNode; className?: string }) {
  return (<section id={id} className={`sheet-grid relative overflow-hidden px-10 py-20 ${className}`}><div className="relative z-10 mx-auto flex max-w-8xl flex-col gap-10 px-6 md:px-14">{children}</div></section>);
}
export function Badge({ id, text, className = "" }: { id: string; text: string; className?: string }) {
  return (<div aria-hidden className={`pointer-events-none relative flex h-28 w-28 items-center justify-center ${className}`}>
    <svg viewBox="0 0 120 120" className="h-28 w-28 animate-spin-slow"><defs><path id={id} d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs>
      <circle cx="60" cy="60" r="56" fill="#fff" stroke="#E7E5E0" /><text fill="#14141A" fontSize="9.5" fontWeight="500" letterSpacing="1.6"><textPath href={`#${id}`}>{text}</textPath></text></svg>
    <span className="absolute h-2.5 w-2.5 rounded-full bg-primary" /></div>);
}
export function Cursor({ name, bg, fill, className = "" }: { name: string; bg: string; fill: string; className?: string }) {
  return (<motion.div aria-hidden animate={{ y: [0, -6, 0] }} transition={{ duration: 3.5, repeat: Infinity, ease: "easeInOut" }} className={`pointer-events-none absolute z-30 select-none ${className}`}>
    <svg width="16" height="18" viewBox="0 0 16 18" className="-rotate-6"><path d="M1.5 1.5L14 7.5L7.8 9.6L5.5 15.5L1.5 1.5Z" fill={fill} stroke="#14141A" strokeWidth="1.1" strokeLinejoin="round" /></svg>
    <span className={`-mt-1 ml-3 block rounded-md px-2 py-0.5 text-xs font-medium ${bg} ${bg === "bg-primary" ? "text-white" : "text-ink"}`}>{name}</span></motion.div>);
}
export const Avatars = ({ size = "h-8 w-8" }: { size?: string }) => (
  <div className="flex -space-x-2">{[["A", "bg-primary text-white"], ["R", "bg-pink"], ["D", "bg-yellow"]].map(([l, c]) => (
    <span key={l} className={`flex ${size} items-center justify-center rounded-full border-2 border-white text-xs font-medium ${c}`}>{l}</span>))}</div>);
