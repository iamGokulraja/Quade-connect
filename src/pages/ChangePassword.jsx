import { useState } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabaseClient";
import { signOut } from "../lib/auth";
import { Field, inputCls } from "../components/ui";

// Shown (instead of the app) to a person whose account HR created with a temporary password.
export default function ChangePassword({ me }) {
  const client = useQueryClient();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [cur, setCur] = useState("");
  const [needCurrent, setNeedCurrent] = useState(false);   // Supabase can be set to ask for the old password too
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (pw.length < 8) return setError("Your password must have at least 8 characters.");
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return setError("Use letters and at least one number.");
    if (pw !== pw2) return setError("The two passwords do not match.");
    setBusy(true);
    if (needCurrent && !cur) { setBusy(false); return setError("Enter the temporary password HR gave you."); }
    const { error: err } = await supabase.auth.updateUser(needCurrent ? { password: pw, current_password: cur } : { password: pw });
    if (err) {
      setBusy(false);
      if (/current password/i.test(err.message) && !needCurrent) { setNeedCurrent(true); return setError("For safety, please also enter the temporary password HR gave you, then save again."); }
      return setError(err.message);
    }
    await supabase.rpc("clear_must_change_password");
    await client.invalidateQueries({ queryKey: ["me"] });
    setBusy(false);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B1120] p-6 text-white">
      <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700/70 bg-[#111C32] p-7">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-sky-500 to-violet-600"><KeyRound size={22} /></span>
        <div>
          <h1 className="text-xl font-bold">Welcome{me?.full_name ? `, ${me.full_name.split(" ")[0]}` : ""}</h1>
          <p className="mt-1 text-sm text-slate-400">Choose your own password to continue. Only you will know it.</p>
        </div>
        {error && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-sm text-red-200">{error}</p>}
        {needCurrent && <Field label="Temporary password (from HR)"><input required type={show ? "text" : "password"} autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} className={inputCls} /></Field>}
        <Field label="New password">
          <div className="relative">
            <input required type={show ? "text" : "password"} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={`${inputCls} !pr-10`} />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </div>
        </Field>
        <Field label="Confirm password"><input required type={show ? "text" : "password"} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={inputCls} /></Field>
        <button disabled={busy} className="w-full rounded-xl bg-blue-600 py-3 font-semibold hover:bg-blue-500 disabled:opacity-60">{busy ? "Saving..." : "Save and continue"}</button>
        <button type="button" onClick={async () => { await signOut(); window.location.href = "/login"; }} className="w-full text-center text-xs text-slate-400 hover:text-white">Sign out</button>
      </form>
    </main>
  );
}
