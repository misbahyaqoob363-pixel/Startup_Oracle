"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { homeFor, useAuth, type UserRole } from "@/context/AuthContext";
import { api, ApiError, WALKTHROUGH_URL } from "@/lib/api";
import { googleSignInEnabled, supabase } from "@/lib/supabase";
import { Field, GoogleMark, Icon, Logo, Notice, Spinner } from "@/components/ui";
import { motion } from "motion/react";
import { DemoPicker } from "@/components/demo";

/** Floating product preview: score, cash curve and a deck slide, gently bobbing. */
function PreviewCards() {
  const float = (delay: number, y = 8) => ({
    animate: { y: [0, -y, 0] },
    transition: { duration: 6, repeat: Infinity, ease: "easeInOut" as const, delay },
  });
  return (
    <div className="relative mt-12 h-[260px] max-w-[560px]">
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }} className="absolute left-0 top-6">
        <motion.div {...float(0)} className="w-[190px] rounded-[20px] border border-white/10 bg-white/[0.06] p-4 backdrop-blur-xl">
          <div className="text-[11px] uppercase tracking-[0.1em] text-white/50">Feasibility</div>
          <div className="mt-2 flex items-center gap-3">
            <svg width="56" height="56" className="-rotate-90">
              <circle cx="28" cy="28" r="23" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="5" />
              <motion.circle cx="28" cy="28" r="23" fill="none" stroke="#30d158" strokeWidth="5" strokeLinecap="round" strokeDasharray={144.5}
                initial={{ strokeDashoffset: 144.5 }} animate={{ strokeDashoffset: 144.5 * 0.22 }} transition={{ delay: 0.9, duration: 1.4, ease: [0.2, 0.8, 0.2, 1] }} />
            </svg>
            <div>
              <div className="text-[30px] font-extralight leading-none">78</div>
              <div className="mt-1 text-[11px] text-[#30d158]">Worth pursuing</div>
            </div>
          </div>
        </motion.div>
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }} className="absolute left-[150px] top-[120px]">
        <motion.div {...float(1.2, 10)} className="w-[230px] rounded-[20px] border border-white/10 bg-white/[0.06] p-4 backdrop-blur-xl">
          <div className="flex items-baseline justify-between text-[11px] text-white/50"><span className="uppercase tracking-[0.1em]">Cash, 24 mo</span><span>Break-even M7</span></div>
          <svg viewBox="0 0 200 60" className="mt-2 h-[60px] w-full">
            <defs>
              <linearGradient id="lg-cash" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0a84ff" stopOpacity="0.45" /><stop offset="100%" stopColor="#0a84ff" stopOpacity="0" /></linearGradient>
            </defs>
            <motion.path d="M0,30 C30,46 50,52 70,48 S120,26 150,16 S190,6 200,4" fill="none" stroke="#0a84ff" strokeWidth="2"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 1, duration: 1.6, ease: [0.2, 0.8, 0.2, 1] }} />
            <path d="M0,30 C30,46 50,52 70,48 S120,26 150,16 S190,6 200,4 L200,60 L0,60 Z" fill="url(#lg-cash)" opacity="0.8" />
          </svg>
        </motion.div>
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }} className="absolute right-0 top-0">
        <motion.div {...float(2.4, 7)} className="w-[220px] overflow-hidden rounded-[16px] border border-white/10 bg-gradient-to-br from-[#141a2b] to-[#0a0c12] p-4 shadow-2xl">
          <div className="text-[9px] uppercase tracking-[0.14em] text-[#4f8cff]">The ask</div>
          <div className="mt-1 text-[22px] font-extralight tracking-tight">Raising PKR 4.5M</div>
          <div className="mt-3 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
            <span className="w-[35%] bg-[#4f8cff]" /><span className="w-[35%] bg-[#8b5cf6]" /><span className="w-[20%] bg-[#4f8cff]/60" /><span className="w-[10%] bg-white/20" />
          </div>
          <div className="mt-3 text-[9px] text-white/40">13 / 13 · Pitch deck</div>
        </motion.div>
      </motion.div>
    </div>
  );
}

type Mode = "signin" | "signup" | "forgot";

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, isLoading, signIn } = useAuth();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(params.get("expired") ? "Your session expired. Sign in again to continue." : null);

  useEffect(() => {
    if (!isLoading && user) router.replace(homeFor(user.role));
  }, [isLoading, user, router]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setInfo(null);
    setCodeSent(false);
    setCode("");
    setPassword("");
  };

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const pwValid = password.length >= 8;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!emailValid) return setError("Enter a valid email address.");
    setBusy(true);
    try {
      if (mode === "forgot") {
        if (!codeSent) {
          const res = await api<{ message: string }>("/auth/forgot-password", { body: { email: email.trim() } });
          setCodeSent(true);
          setInfo(res.message);
        } else {
          if (!/^\d{6}$/.test(code.trim())) throw new ApiError("Enter the 6-digit code.", 400);
          if (!pwValid) throw new ApiError("Choose a password with at least 8 characters.", 400);
          const res = await api<{ message: string }>("/auth/forgot-password", {
            body: { email: email.trim(), reset_code: code.trim(), new_password: password },
          });
          switchMode("signin");
          setInfo(res.message);
        }
        return;
      }
      if (mode === "signup" && !pwValid) throw new ApiError("Choose a password with at least 8 characters.", 400);
      const res = await api<{ email: string; role: UserRole; token: string }>(mode === "signup" ? "/auth/signup" : "/auth/login", {
        body: { email: email.trim(), password },
      });
      signIn(res);
      router.replace(mode === "signup" || !res.role ? "/onboarding" : homeFor(res.role));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Something went wrong. Try again.";
      setError(msg);
      if (err instanceof ApiError && err.status === 404 && mode === "signin") setMode("signup");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    if (!supabase) return;
    setError(null);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/login` },
    });
    if (err) setError(err.message);
  };

  const title = mode === "signup" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Welcome back";
  const subtitle =
    mode === "signup"
      ? "Free to use. Analyse ideas, save reports and meet investors."
      : mode === "forgot"
        ? codeSent
          ? "Enter the 6-digit code and choose a new password."
          : "We’ll issue a 6-digit code for your account."
        : "Sign in to continue to your workspace.";

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-[#06070b] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <span className="login-blob left-[-12%] top-[-10%] h-[520px] w-[520px] bg-[#0a84ff]" />
          <span className="login-blob login-blob-b right-[-18%] top-[28%] h-[460px] w-[460px] bg-[#bf5af2]" />
          <span className="login-blob login-blob-c bottom-[-16%] left-[20%] h-[420px] w-[420px] bg-[#30d158] opacity-40" />
          <span className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_70%_60%_at_40%_40%,#000_20%,transparent_75%)]" />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_60%)]" aria-hidden="true" />
        <div className="relative flex items-center gap-3">
          <Logo size={38} animated />
          <div>
            <div className="text-[16px] font-semibold tracking-tight">Startup <span className="bg-gradient-to-r from-[#5ac8fa] via-[#0a84ff] to-[#bf5af2] bg-clip-text text-transparent">Oracle</span></div>
            <div className="text-[11.5px] text-white/45">Idea to investor-ready</div>
          </div>
        </div>

        <div className="relative">
          <motion.h1
            initial={{ opacity: 0, y: 16, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
            className="font-display max-w-[560px] text-[54px] leading-[1.02] text-white"
          >
            Your idea, <span className="bg-gradient-to-r from-[#5ac8fa] via-[#0a84ff] to-[#bf5af2] bg-clip-text text-transparent">investor-ready</span> in a minute.
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3, duration: 0.8 }} className="mt-5 max-w-[500px] text-[15.5px] leading-relaxed text-white/60">
            A traceable feasibility verdict, a live financial model, a 13-slide pitch deck, simulated investor pitches and a team plan, from one plain-English description.
          </motion.p>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45, duration: 0.8 }} className="mt-6 flex flex-wrap gap-2">
            {["Founders", "Investors", "Talent"].map((t, i) => (
              <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[12px] text-white/70 backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: ["#0a84ff", "#30d158", "#ff9f0a"][i] }} /> {t}
              </span>
            ))}
          </motion.div>
          <PreviewCards />
        </div>

        <p className="relative text-[12.5px] text-white/40">Estimates, not guarantees. Every number shows its assumptions.</p>
      </aside>

      {/* Form */}
      <main className="relative flex items-center justify-center px-5 py-12 sm:px-10">
        <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
          className="material-strong w-full max-w-[440px] rounded-[28px] border border-line p-7 shadow-pop sm:p-9">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <Logo size={32} animated />
            <span className="text-[15px] font-semibold tracking-tight">Startup <span className="text-gradient">Oracle</span></span>
          </div>
          <h2 className="font-display text-[34px] text-ink">{title}</h2>
          <p className="mt-1.5 text-[14px] text-ink-2">{subtitle}</p>

          {googleSignInEnabled && mode !== "forgot" && (
            <>
              <button type="button" onClick={google} className="btn btn-secondary btn-lg mt-7 w-full">
                <GoogleMark size={18} /> Continue with Google
              </button>
              <div className="my-6 flex items-center gap-3 text-[12px] text-ink-3">
                <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
              </div>
            </>
          )}

          <form onSubmit={submit} className={`space-y-4 ${googleSignInEnabled && mode !== "forgot" ? "" : "mt-7"}`} noValidate>
            {info && <Notice tone="info">{info}</Notice>}
            {error && <Notice tone="danger">{error}</Notice>}

            <Field label="Email" htmlFor="email">
              <input
                id="email"
                type="email"
                autoComplete="email"
                className="field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                disabled={mode === "forgot" && codeSent}
                autoFocus
              />
            </Field>

            {mode === "forgot" && codeSent && (
              <Field label="6-digit code" htmlFor="code">
                <input
                  id="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className="field tabular tracking-[0.3em]"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="••••••"
                />
              </Field>
            )}

            {(mode !== "forgot" || codeSent) && (
              <Field
                label={mode === "forgot" ? "New password" : "Password"}
                htmlFor="password"
                hint={mode !== "signin" ? (pwValid || !password ? "At least 8 characters." : `${8 - password.length} more character${8 - password.length === 1 ? "" : "s"}`) : undefined}
              >
                <div className="relative">
                  <input
                    id="password"
                    type={showPw ? "text" : "password"}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    className="field !pr-10"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === "signin" ? "Your password" : "Create a password"}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ink-3 hover:text-ink"
                    aria-label={showPw ? "Hide password" : "Show password"}
                  >
                    <Icon name={showPw ? "eyeOff" : "eye"} size={16} />
                  </button>
                </div>
              </Field>
            )}


            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
              {busy && <Spinner size={16} />}
              {mode === "signup" ? "Create account" : mode === "forgot" ? (codeSent ? "Set new password" : "Get reset code") : "Sign in"}
            </button>
          </form>

          {mode !== "forgot" && <DemoPicker />}

          <p className="mt-6 text-center text-[13.5px] text-ink-2">
            {mode === "signin" ? (
              <>
                New here?{" "}
                <button onClick={() => switchMode("signup")} className="font-medium text-accent-text hover:underline">Create an account</button>
              </>
            ) : (
              <>
                {mode === "signup" ? "Already have an account? " : "Remembered it? "}
                <button onClick={() => switchMode("signin")} className="font-medium text-accent-text hover:underline">Sign in</button>
              </>
            )}
          </p>

          <div className="mt-5 border-t border-line pt-5 text-center">
            <a href={WALKTHROUGH_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm text-ink-2 hover:text-ink">
              <Icon name="layers" size={15} /> How Startup Oracle works <Icon name="external" size={13} />
            </a>
          </div>
        </motion.div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}
