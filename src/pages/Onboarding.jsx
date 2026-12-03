import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle, Camera, Check, CheckCircle2, ChevronDown, Eye, EyeOff, GraduationCap, HeartHandshake, KeyRound,
  Loader2, Smile, UserRound, X,
} from "lucide-react";

import { supabase } from "../lib/supabaseClient";
import { queryClient } from "../lib/queryClient";
import { ROLE_HOME, ROLE_LABEL } from "../lib/constants";
import { PHOTO_TYPES, uploadAvatar } from "../hooks/spotlight";
import { Field, inputCls } from "../components/ui";

// Where people land from the invitation e-mail. The link signs them in; this page collects their details and a password.
// Everything is saved through the database function save_my_details (it re-checks every value on the server).

const EMPTY = {
  full_name: "", date_of_birth: "", phone: "", gender: "", marital_status: "", city: "", state: "", address: "",
  father_name: "", mother_name: "", spouse_name: "",
  emergency_name: "", emergency_relation: "", emergency_phone: "",
  qualification: "", experience: "", languages: [], skills: [], hobbies: [], interests: [], blood_group: "", about: "",
  password: "", confirm: "",
};

// ---- dropdown options come from the database (profile_options), so HR can add more later ----
function useOptions() {
  return useQuery({
    queryKey: ["profile-options"],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profile_options").select("kind, value").eq("is_active", true).order("sort").order("value");
      if (error) throw error;
      const by = {};
      (data || []).forEach((o) => { (by[o.kind] ||= []).push(o.value); });
      return by;
    },
  });
}

// A dropdown that lets you tick several values (hobbies, interests, skills ...).
function MultiSelect({ options = [], value, onChange, placeholder, max = 12 }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const toggle = (o) => {
    if (value.includes(o)) onChange(value.filter((x) => x !== o));
    else if (value.length < max) onChange([...value, o]);
  };
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className={`${inputCls} flex items-center justify-between text-left`}>
        <span className={value.length ? "text-white" : "text-slate-500"}>{value.length ? `${value.length} selected` : placeholder}</span>
        <ChevronDown size={16} className={`text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul role="listbox" aria-multiselectable className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-700 bg-[#0D172A] p-1 shadow-2xl">
          {options.map((o) => {
            const on = value.includes(o);
            return (
              <li key={o}>
                <button type="button" role="option" aria-selected={on} onClick={() => toggle(o)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-white/5 ${on ? "text-white" : "text-slate-300"}`}>
                  <span className={`grid h-4 w-4 place-items-center rounded border ${on ? "border-blue-500 bg-blue-600" : "border-slate-600"}`}>{on && <Check size={12} />}</span>
                  {o}
                </button>
              </li>
            );
          })}
          {options.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No options available.</li>}
        </ul>
      )}
      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {value.map((v) => (
            <span key={v} className="flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/15 py-0.5 pl-2.5 pr-1 text-xs text-blue-100">
              {v}
              <button type="button" onClick={() => toggle(v)} aria-label={`Remove ${v}`} className="rounded-full p-0.5 hover:bg-blue-500/30"><X size={11} /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const Select = ({ value, onChange, options = [], placeholder = "Select...", required }) => (
  <select required={required} className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{placeholder}</option>
    {options.map((o) => <option key={o} value={o}>{o}</option>)}
  </select>
);

const Section = ({ icon: Icon, title, hint, children }) => (
  <section className="rounded-2xl border border-slate-700/70 bg-[#101B35] p-5 sm:p-6">
    <div className="mb-4 flex items-center gap-3">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-600/20 text-blue-300"><Icon size={18} /></span>
      <div>
        <h2 className="text-base font-bold text-white">{title}</h2>
        {hint && <p className="text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
  </section>
);

const Screen = ({ children }) => (
  <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0B1120] p-6 text-center text-white">{children}</main>
);

// The e-mail link was opened: wait a moment for Supabase to read the session from the address bar.
function useInviteSession() {
  const [state, setState] = useState({ status: "checking", session: null, linkError: "" });
  useEffect(() => {
    let alive = true;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const search = new URLSearchParams(window.location.search);
    const linkError = hash.get("error_description") || search.get("error_description") || "";
    const finish = (session) => { if (alive) setState({ status: session ? "ready" : "none", session, linkError }); };
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => { if (session) finish(session); });
    supabase.auth.getSession().then(({ data }) => { if (data.session) finish(data.session); });
    const t = setTimeout(() => supabase.auth.getSession().then(({ data }) => finish(data.session)), 2500);
    return () => { alive = false; clearTimeout(t); sub.subscription.unsubscribe(); };
  }, []);
  return state;
}

export default function Onboarding() {
  const navigate = useNavigate();
  const { status, session, linkError } = useInviteSession();
  const options = useOptions();
  const o = options.data || {};

  const profileQ = useQuery({
    queryKey: ["onboarding-profile", session?.user?.id],
    enabled: !!session?.user?.id,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, full_name, email, role, onboarding_completed").eq("id", session.user.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const profile = profileQ.data;

  const [f, setF] = useState(EMPTY);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  const input = (k) => ({ value: f[k], onChange: (e) => set(k)(e.target.value) });

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // someone who already finished onboarding goes straight to their dashboard
  useEffect(() => {
    if (profile && profile.onboarding_completed !== false && !done) navigate(ROLE_HOME[profile.role] || "/login", { replace: true });
  }, [profile, done, navigate]);

  const maxDob = useMemo(() => { const d = new Date(); d.setFullYear(d.getFullYear() - 16); return d.toISOString().slice(0, 10); }, []);

  const pickPhoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return setError("Use a JPG, PNG, WebP or GIF photo.");
    if (file.size > 5 * 1024 * 1024) return setError("The photo must be under 5 MB.");
    setError("");
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (f.password.length < 8) return setError("Your password must have at least 8 characters.");
    if (f.password !== f.confirm) return setError("The two passwords do not match.");
    setBusy(true);
    try {
      const { error: pwErr } = await supabase.auth.updateUser({ password: f.password });
      if (pwErr) throw pwErr;
      const { password, confirm, ...details } = f;       // eslint-disable-line no-unused-vars
      const { error: saveErr } = await supabase.rpc("save_my_details", { p: details });
      if (saveErr) throw saveErr;
      let photoNote = "";
      if (photo) {
        try { await uploadAvatar(session.user.id, null, photo); } catch { photoNote = "Your photo could not be uploaded. You can add it later in My Profile."; }
      }
      queryClient.clear();
      setDone({ role: profile?.role, photoNote });
    } catch (err) {
      setError(err.message || "Could not save your details. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  // ------------------------------------------------------------------ states
  if (status === "checking" || (status === "ready" && profileQ.isLoading)) {
    return <Screen><Loader2 className="animate-spin text-blue-400" /><p className="text-slate-300">Opening your invitation...</p></Screen>;
  }
  if (done) {
    return (
      <Screen>
        <CheckCircle2 size={56} className="text-emerald-400" />
        <h1 className="text-2xl font-bold">You are all set{f.full_name ? `, ${f.full_name.split(" ")[0]}` : ""}!</h1>
        <p className="max-w-md text-sm text-slate-300">Your profile and password are saved. From now on sign in with <strong className="text-white">{profile?.email || session?.user?.email}</strong> and the password you just created.</p>
        {done.photoNote && <p className="max-w-md text-xs text-amber-300">{done.photoNote}</p>}
        <button onClick={() => navigate(ROLE_HOME[done.role] || "/login", { replace: true })} className="rounded-xl bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-500">Open QUADE Connect</button>
      </Screen>
    );
  }
  if (status === "none" || !profile || profileQ.error) {
    return (
      <Screen>
        <AlertCircle size={48} className="text-amber-400" />
        <h1 className="text-xl font-bold">This invitation link cannot be used</h1>
        <p className="max-w-md text-sm text-slate-300">{linkError || "The link has expired or was already used. Invitation links work for 24 hours and only once."}</p>
        <p className="max-w-md text-sm text-slate-400">Already finished your details? Sign in below. Otherwise ask HR to send you a new invitation.</p>
        <button onClick={() => navigate("/login")} className="rounded-xl bg-blue-600 px-6 py-3 font-semibold hover:bg-blue-500">Go to sign in</button>
      </Screen>
    );
  }

  return (
    <main className="min-h-screen bg-[#0B1120] px-4 py-8 text-white">
      <form onSubmit={submit} className="mx-auto max-w-3xl space-y-5">
        <header className="rounded-2xl border border-blue-500/20 bg-gradient-to-br from-blue-600/25 via-indigo-600/15 to-transparent p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-blue-300">QUADE Connect</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Welcome! Let&rsquo;s set up your profile</h1>
          <p className="mt-2 text-sm text-slate-300">
            You were invited as <strong className="text-white">{ROLE_LABEL[profile.role] || profile.role}</strong> with <strong className="text-white">{profile.email}</strong>.
            Fill in your details and choose a password. It takes about 3 minutes. Fields marked * are required.
          </p>
        </header>

        {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</div>}

        <Section icon={KeyRound} title="Your login" hint="You will sign in with your e-mail and this password.">
          <Field label="E-mail (cannot be changed)"><input className={`${inputCls} opacity-70`} value={profile.email || ""} readOnly /></Field>
          <div />
          <Field label="Create password *">
            <div className="relative">
              <input required type={show ? "text" : "password"} minLength={8} autoComplete="new-password" className={`${inputCls} !pr-10`} placeholder="At least 8 characters" {...input("password")} />
              <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </Field>
          <Field label="Confirm password *"><input required type={show ? "text" : "password"} autoComplete="new-password" className={inputCls} placeholder="Type it again" {...input("confirm")} /></Field>
        </Section>

        <Section icon={UserRound} title="About you" hint="Basic personal details. Only you, HR and Admin can see the private ones.">
          <Field label="Full name *"><input required maxLength={80} className={inputCls} placeholder="As on your ID" {...input("full_name")} /></Field>
          <Field label="Date of birth *"><input required type="date" max={maxDob} min="1940-01-01" className={inputCls} {...input("date_of_birth")} /></Field>
          <Field label="Phone number *"><input required type="tel" inputMode="tel" maxLength={20} className={inputCls} placeholder="+91 98765 43210" {...input("phone")} /></Field>
          <Field label="Gender *"><Select required value={f.gender} onChange={set("gender")} options={o.gender} /></Field>
          <Field label="Blood group *"><Select required value={f.blood_group} onChange={set("blood_group")} options={o.blood_group} /></Field>
          <Field label="Marital status"><Select value={f.marital_status} onChange={set("marital_status")} options={o.marital_status} /></Field>
          <Field label="City"><input maxLength={80} className={inputCls} {...input("city")} /></Field>
          <Field label="State"><input maxLength={80} className={inputCls} {...input("state")} /></Field>
          <div className="sm:col-span-2"><Field label="Address"><textarea rows={2} maxLength={300} className={inputCls} placeholder="House / street / area / PIN code" value={f.address} onChange={(e) => set("address")(e.target.value)} /></Field></div>
          <div className="sm:col-span-2"><Field label="Photo (optional) - becomes your QUADE Connect profile picture">
            <div className="flex items-center gap-4">
              {preview ? <img src={preview} alt="Your profile preview" className="h-16 w-16 rounded-full object-cover ring-2 ring-blue-500/40" /> : <span className="grid h-16 w-16 place-items-center rounded-full bg-slate-800 text-slate-500"><Camera size={22} /></span>}
              <label className="cursor-pointer rounded-xl border border-slate-600 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800">
                {preview ? "Change photo" : "Choose photo"}<input type="file" accept={PHOTO_TYPES.join(",")} className="hidden" onChange={pickPhoto} />
              </label>
              {preview && <button type="button" onClick={() => { setPhoto(null); setPreview(""); }} className="text-sm text-slate-400 hover:text-white">Remove</button>}
            </div>
          </Field></div>
        </Section>

        <Section icon={HeartHandshake} title="Family & emergency contact" hint="Used only in an emergency. Visible to you, HR and Admin.">
          <Field label="Father's name"><input maxLength={80} className={inputCls} {...input("father_name")} /></Field>
          <Field label="Mother's name"><input maxLength={80} className={inputCls} {...input("mother_name")} /></Field>
          {f.marital_status === "Married" && <Field label="Spouse's name"><input maxLength={80} className={inputCls} {...input("spouse_name")} /></Field>}
          <Field label="Emergency contact name *"><input required maxLength={80} className={inputCls} {...input("emergency_name")} /></Field>
          <Field label="Relationship"><Select value={f.emergency_relation} onChange={set("emergency_relation")} options={o.relation} /></Field>
          <Field label="Emergency contact phone *"><input required type="tel" inputMode="tel" maxLength={20} className={inputCls} {...input("emergency_phone")} /></Field>
        </Section>

        <Section icon={GraduationCap} title="Education & skills">
          <Field label="Highest qualification"><Select value={f.qualification} onChange={set("qualification")} options={o.qualification} /></Field>
          <Field label="Total experience"><Select value={f.experience} onChange={set("experience")} options={o.experience} /></Field>
          <Field label="Languages you speak"><MultiSelect options={o.language} value={f.languages} onChange={set("languages")} placeholder="Select languages" /></Field>
          <Field label="Software & skills"><MultiSelect options={o.skill} value={f.skills} onChange={set("skills")} placeholder="Select skills" /></Field>
        </Section>

        <Section icon={Smile} title="Hobbies & interests" hint="Helps teammates get to know you.">
          <Field label="Hobbies"><MultiSelect options={o.hobby} value={f.hobbies} onChange={set("hobbies")} placeholder="Select hobbies" /></Field>
          <Field label="Interested in"><MultiSelect options={o.interest} value={f.interests} onChange={set("interests")} placeholder="Select interests" /></Field>
          <div className="sm:col-span-2"><Field label="A line about you (optional)"><textarea rows={2} maxLength={300} className={inputCls} value={f.about} onChange={(e) => set("about")(e.target.value)} /></Field></div>
        </Section>

        <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3.5 text-base font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60">
          {busy ? <><Loader2 size={18} className="animate-spin" /> Saving...</> : "Save and create my account"}
        </button>
        <p className="pb-6 text-center text-xs text-slate-500">After saving you are signed in. Next time use your e-mail and password on the sign-in page.</p>
      </form>
    </main>
  );
}
