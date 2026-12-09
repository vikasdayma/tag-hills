`
// import Link from "next/link";
// import { ShieldCheck, ArrowRight } from "lucide-react";

// export default function LandingPage() {
//   return (
//     <div className="min-h-screen bg-[#0c0e14] text-[#e2e2eb] flex flex-col">
//       <header className="flex items-center justify-between px-6 py-5 max-w-7xl mx-auto w-full">
//         <span className="flex items-center gap-2 text-lg font-bold text-[#adc6ff]">
//           <ShieldCheck className="h-5 w-5 text-[#4d8eff]" /> Control AI
//         </span>
//         <Link href="/login" className="rounded-lg bg-[#4d8eff] px-4 py-2 text-xs font-mono font-bold uppercase tracking-wide text-white hover:bg-[#3b7cee]">
//           Sign in
//         </Link>
//       </header>

//       <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
//         <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">Your headline here.</h1>
//         <p className="max-w-xl text-[#c2c6d6]">One line about what Control AI does.</p>
//         <Link href="/login" className="inline-flex items-center gap-2 rounded-lg bg-[#4d8eff] px-6 py-3 text-sm font-bold text-white hover:bg-[#3b7cee]">
//           Get started <ArrowRight className="h-4 w-4" />
//         </Link>
//       </main>
//     </div>
//   );
// }

`;

import DemoGrid from "@/components/home/DemoGrid";
import Features from "@/components/home/Features";
import Hero from "@/components/home/Hero";
import HowItWorks from "@/components/home/HowItWorks";
import Numbers from "@/components/home/Numbers";
import Problem from "@/components/home/Problem";
import React from "react";

const Home = () => {
  return (
    <div>
      <Hero />
      <DemoGrid />
      <Problem />
      <Features />
      <HowItWorks />

      <Numbers />
    </div>
  );
};

export default Home;
