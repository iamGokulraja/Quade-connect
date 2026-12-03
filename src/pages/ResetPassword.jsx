import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { queryClient } from "../lib/queryClient";
import { Field, inputCls } from "../components/ui";

// Opened from the "Forgot password?" e-mail. The link signs the person in; here they choose a new password.
export default function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState("checking");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { if (s && alive) setReady("ready"); });
    supabase.auth.getSession().then(({ data }) => { if (alive && data.session) setReady("ready"); });
    const t = setTimeout(() => supabase.auth.getSession().then(({ data }) => alive && setReady(data.session ? "ready" : "none")), 2500);
    return () => { alive = false; clearTimeout(t); sub.subscription.unsubscribe(); };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (pw.length < 8) return setError("Your password must have at least 8 characters.");
    if (pw !== pw2) return setError("The two passwords do not match.");
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (err) return setError(err.message);
    queryClient.clear();
    setDone(true);
  };

  const shell = (c) => <main className="flex min-h-screen items-center justify-center bg-[#0B1120] p-6 text-white"><div className="w-full max-w-md rounded-2xl border border-slate-700/70 bg-[#101B35] p-7">{c}</div></main>;
  if (ready === "checking") return shell(<p className="flex items-center gap-3 text-slate-300"><Loader2 className="animate-spin" /> Checking your link...</p>);
  if (ready === "none") return shell(<><AlertCircle className="mb-3 text-amber-400" /><h1 className="text-xl font-bold">This link cannot be used</h1><p className="mt-2 text-sm text-slate-300">It has expired or was already used. Request a new one from the sign-in page (Forgot password).</p><button onClick={() => navigate("/login")} className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 font-semibold hover:bg-blue-500">Go to sign in</button></>);
  if (done) return shell(<><CheckCircle2 size={40} className="mb-3 text-emerald-400" /><h1 className="text-xl font-bold">Password updated</h1><p className="mt-2 text-sm text-slate-300">Sign in with your new password.</p><button onClick={async () => { await supabase.auth.signOut(); navigate("/login", { replace: true }); }} className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 font-semibold hover:bg-blue-500">Go to sign in</button></>);
  return shell(
    <form onSubmit={submit} className="space-y-4">
      <h1 className="text-xl font-bold">Choose a new password</h1>
      {error && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-sm text-red-200">{error}</p>}
      <Field label="New password">
        <div className="relative">
          <input required minLength={8} type={show ? "text" : "password"} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={`${inputCls} !pr-10`} />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
        </div>
      </Field>
      <Field label="Confirm password"><input required type={show ? "text" : "password"} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={inputCls} /></Field>
      <button disabled={busy} className="w-full rounded-xl bg-blue-600 py-3 font-semibold hover:bg-blue-500 disabled:opacity-60">{busy ? "Saving..." : "Save password"}</button>
    </form>
  );
}
