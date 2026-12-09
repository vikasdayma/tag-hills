"use client";

import React, { useState, FormEvent, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  User,
  Lock,
  ArrowRight,
  KeyRound,
  AlertCircle,
  Sparkles,
  CheckCircle2,
} from "lucide-react";

function LoginForm() {
  const searchParams = useSearchParams();
  const redirect = searchParams.get("from") || searchParams.get("redirect") || "/workspaces";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Quick Demo Accounts Helper
  const demoAccounts = [
    { role: "Administrator", user: "org_admin_ace", pass: "SecurePassword2026!" },
    { role: "HR Manager", user: "hr_manager_ace", pass: "SecurePassword2026!" },
    { role: "Finance Lead", user: "finance_manager_ace", pass: "SecurePassword2026!" },
  ];

  function fillDemo(user: string, pass: string) {
    setUsername(user);
    setPassword(pass);
    setError("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Invalid username or password. Please try again.");
        return;
      }

      if (data.user.systemRole === "ADMIN") {
        window.location.href = "/admin/dashboard";
      } else {
        window.location.href = redirect.startsWith("/admin") ? "/" : redirect;
      }
    } catch {
      setError("Network error connecting to authentication service.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0c0e14] text-[#e2e2eb] font-sans flex flex-col justify-between relative overflow-hidden select-none antialiased">
      {/* Background Video Player without sound */}
      <video
        autoPlay
        loop
        muted
        playsInline
        className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none opacity-45 mix-blend-screen scale-105"
      >
        <source src="/background-login.mp4" type="video/mp4" />
      </video>

      {/* Dark Ambient Overlay to maintain crystal readability */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0c0e14]/85 via-[#111319]/75 to-[#0c0e14]/90 z-0 pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-[radial-gradient(circle,rgba(77,142,255,0.12)_0%,rgba(17,19,25,0)_70%)] pointer-events-none z-0 blur-2xl" />

      {/* Main Content Area */}
      <main className="flex-grow flex items-center justify-center p-4 sm:p-8 relative z-10 py-12">
        <div className="w-full max-w-md">
          
          {/* Branding Header */}
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-[#adc6ff] tracking-tight mb-1 flex items-center justify-center gap-2 drop-shadow-md">
              <ShieldCheck className="h-8 w-8 text-[#4d8eff]" />
              <span>Control AI</span>
            </h1>
            <p className="text-xs font-mono font-medium text-[#c2c6d6] uppercase tracking-widest">
              Enterprise Tier
            </p>
          </div>

          {/* Login Card (Glass Panel) */}
          <div className="bg-[#1a1c24]/90 backdrop-blur-2xl border border-white/10 p-8 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.8)] relative overflow-hidden">
            {/* Top Inner Subtle Glow Line */}
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#4d8eff] to-transparent opacity-70" />

            {/* Error Banner */}
            {error && (
              <div className="mb-6 p-3 rounded-lg bg-[#93000a]/40 border border-[#ffb4ab]/30 text-[#ffdad6] text-xs flex items-center gap-2 font-mono animate-in fade-in">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#ffb4ab]" />
                <span>{error}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Username Field */}
              <div>
                <label className="block text-xs font-mono text-[#c2c6d6] mb-2 uppercase tracking-wide">
                  Username or ID
                </label>
                <div className="relative">
                  <User className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8c909f]" />
                  <input
                    id="username"
                    name="username"
                    type="text"
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="Enter your login ID"
                    autoComplete="username"
                    required
                    className="w-full bg-[#14161d] border border-white/10 rounded-lg pl-10 pr-4 py-3 text-sm text-[#e2e2eb] placeholder-[#8c909f] focus:outline-none focus:border-[#4d8eff] focus:ring-2 focus:ring-[#4d8eff]/20 transition-all font-sans"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-xs font-mono text-[#c2c6d6] uppercase tracking-wide">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => fillDemo("org_admin_ace", "SecurePassword2026!")}
                    className="text-xs text-[#adc6ff] hover:text-[#d8e2ff] transition-colors"
                  >
                    Quick Fill Admin
                  </button>
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8c909f]" />
                  <input
                    id="password"
                    name="password"
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    className="w-full bg-[#14161d] border border-white/10 rounded-lg pl-10 pr-4 py-3 text-sm text-[#e2e2eb] placeholder-[#8c909f] focus:outline-none focus:border-[#4d8eff] focus:ring-2 focus:ring-[#4d8eff]/20 transition-all font-sans"
                  />
                </div>
              </div>

              {/* Sign In CTA */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-[#4d8eff] hover:bg-[#3b7cee] hover:shadow-[0_0_20px_rgba(77,142,255,0.4)] disabled:opacity-50 text-white rounded-lg font-mono text-xs font-bold flex items-center justify-center gap-2 uppercase tracking-wide transition-all shadow-lg active:scale-[0.99]"
                >
                  <span>{loading ? "Authenticating..." : "Sign In"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>

            {/* Divider */}
            <div className="mt-6 flex items-center">
              <div className="flex-grow h-px bg-white/10" />
              <span className="px-4 text-xs font-mono text-[#8c909f] uppercase tracking-wider">
                Or
              </span>
              <div className="flex-grow h-px bg-white/10" />
            </div>

            {/* SSO Action */}
            <div className="mt-6">
              <button
                type="button"
                onClick={() => fillDemo("finance_manager_ace", "SecurePassword2026!")}
                className="w-full py-3 bg-[#14161d]/80 hover:bg-[#20232d] border border-white/10 hover:border-white/20 text-[#e2e2eb] rounded-lg font-mono text-xs font-semibold flex items-center justify-center gap-2 uppercase tracking-wide transition-all"
              >
                <KeyRound className="h-4 w-4 text-[#adc6ff]" />
                <span>Sign in with SSO</span>
              </button>
            </div>

            {/* Demo Presets Chips */}
            <div className="mt-6 pt-5 border-t border-white/10 space-y-2">
              <div className="text-[11px] font-mono text-[#8c909f] flex justify-between">
                <span className="uppercase">Demo Logins:</span>
                <span>Pass: SecurePassword2026!</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {demoAccounts.map(d => (
                  <button
                    key={d.user}
                    type="button"
                    onClick={() => fillDemo(d.user, d.pass)}
                    className="p-2 rounded-lg bg-[#20232d]/70 hover:bg-[#282d3b] border border-white/5 hover:border-[#4d8eff]/40 text-center transition-all"
                  >
                    <div className="text-[10px] font-bold text-[#adc6ff] truncate">
                      {d.role}
                    </div>
                  </button>
                ))}
              </div>
            </div>

          </div>

          {/* System Status Banner */}
          <div className="mt-6 text-center flex items-center justify-center gap-2 text-xs font-mono text-[#c2c6d6]">
            <div className="w-2 h-2 rounded-full bg-emerald-400 opacity-90 shadow-[0_0_8px_rgba(52,211,153,0.6)] animate-pulse" />
            <span>System Status: Secure</span>
          </div>

        </div>
      </main>

      {/* Enterprise Security Footer */}
      <footer className="bg-[#0c0e14]/90 backdrop-blur-md w-full py-6 border-t border-white/5 z-10 relative">
        <div className="flex flex-col md:flex-row justify-between items-center px-6 max-w-7xl mx-auto gap-4">
          <div className="text-sm font-semibold text-[#e2e2eb] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#4d8eff]" />
            <span>Control AI</span>
          </div>
          
          <nav className="flex flex-wrap justify-center gap-6 text-xs font-mono text-[#c2c6d6]">
            <a href="#" className="hover:text-[#adc6ff] transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-[#adc6ff] transition-colors">Terms of Service</a>
            <a href="#" className="hover:text-[#adc6ff] transition-colors">Security Compliance</a>
            <a href="#" className="hover:text-[#adc6ff] transition-colors">Status</a>
          </nav>

          <div className="text-xs font-mono text-[#8c909f]">
            &copy; 2026 Control AI Enterprise Security. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0c0e14] flex items-center justify-center text-[#8c909f] text-xs font-mono">
          Loading Control AI Gateway...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
