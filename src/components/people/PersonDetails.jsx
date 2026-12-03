import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Droplets, KeyRound, MapPin, Phone, Save } from "lucide-react";

import { SWITCHABLE_ROLES, callEdge, useRefreshPeople } from "../../hooks/people";
import { useMe } from "../../hooks/queries";
import { Field, Loading, btnPrimary } from "../ui";
import Avatar from "../spotlight/Avatar";
import { supabase } from "../../lib/supabaseClient";
import toast from "../../lib/toast";

const nm = (p) => p?.full_name || p?.email || "Name not provided";
const dash = (v) => (v === null || v === undefined || v === "" ? "—" : v);
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");

const Tile = ({ label, value, icon: Icon }) => (
  <div className="rounded-xl border border-slate-800 bg-[#0D172A] p-3">
    <p className="flex items-center gap-1 text-[11px] uppercase text-slate-500">{Icon && <Icon size={11} />}{label}</p>
    <p className="mt-1 break-words font-medium text-white">{value}</p>
  </div>
);
const Chips = ({ title, list, tone }) => (
  <div className="rounded-xl border border-slate-800 bg-[#0D172A] p-3.5">
    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{title}</p>
    <div className="mt-2 flex flex-wrap gap-1.5">
      {list?.length ? list.map((h) => <span key={h} className={`rounded-full border px-2.5 py-0.5 text-xs ${tone}`}>{h}</span>) : <span className="text-xs text-slate-500">Not provided</span>}
    </div>
  </div>
);

// Everything HR / Admin may see about one person, plus the role switch (never for Admin / HR / client accounts).
// Private details come from employee_details (readable only by the person, HR and Admin).
export default function PersonDetails({ person }) {
  const refresh = useRefreshPeople();
  const { data: me } = useMe();
  const [newPassword, setNewPassword] = useState(null);
  const [role, setRole] = useState(person.role);
  const [saving, setSaving] = useState(false);
  useEffect(() => setRole(person.role), [person.id, person.role]);

  const q = useQuery({
    queryKey: ["person-details", person.id],
    queryFn: async () => {
      const [p, d] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", person.id).maybeSingle(),
        supabase.from("employee_details").select("*").eq("user_id", person.id).maybeSingle(),
      ]);
      if (p.error) throw p.error;
      if (d.error) throw d.error;
      return { p: p.data, d: d.data };
    },
  });
  if (q.isLoading) return <Loading text="Loading profile..." />;
  const p = q.data?.p || person;
  const d = q.data?.d;
  const canSwitch = SWITCHABLE_ROLES.some((r) => r.value === person.role);

  const save = async () => {
    setSaving(true);
    try {
      const { error } = await supabase.rpc("hr_update_user_role", { p_user_id: person.id, p_new_role: role });
      if (error) throw error;
      toast.success(`${nm(p)} is now ${SWITCHABLE_ROLES.find((r) => r.value === role)?.label}. Their menu updates on their next page load.`);
      refresh();
    } catch (e) {
      toast.error(e.message);
      setRole(person.role);
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async () => {
    if (!window.confirm(`Make a new temporary password for ${nm(p)}? Their old password stops working.`)) return;
    try { const r = await callEdge("bulk-create-users", { action: "reset_password", user_id: person.id }); setNewPassword(r.password); }
    catch (e) { toast.error(e.message); }
  };
  const extra = Object.entries(d?.extra || {});

  return (
    <div className="space-y-5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0D172A] p-4">
        <div className="flex items-center gap-3">
          {p.avatar_path ? <Avatar name={nm(p)} path={p.avatar_path} size={56} /> : (
            <span className="grid h-14 w-14 place-items-center rounded-full bg-blue-600/30 text-lg font-bold text-blue-200">{nm(p).charAt(0).toUpperCase()}</span>
          )}
          <div>
            <p className="font-bold text-white">{p.designation || "Team member"}</p>
            <p className="text-xs text-slate-400">{p.department || "No department"} · Joined {fmt(p.created_at)}</p>
          </div>
        </div>
        {canSwitch ? (
          <div className="flex items-end gap-2">
            <Field label="Role">
              <select className="rounded-lg border border-slate-700 bg-[#111C32] px-3 py-2 text-xs text-white" value={role} onChange={(e) => setRole(e.target.value)}>
                {SWITCHABLE_ROLES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            <button type="button" onClick={save} disabled={saving || role === person.role} className={`${btnPrimary} !px-3 !py-2 !text-xs`}><Save size={14} /> {saving ? "Saving..." : "Update role"}</button>
          </div>
        ) : <p className="text-xs text-slate-500">The role of this account cannot be changed here.</p>}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile label="Phone" value={dash(p.phone)} icon={Phone} />
        <Tile label="Date of birth" value={fmt(p.date_of_birth)} icon={CalendarDays} />
        <Tile label="Blood group" value={dash(d?.blood_group)} icon={Droplets} />
        <Tile label="Gender" value={dash(d?.gender)} />
        <Tile label="Marital status" value={dash(d?.marital_status)} />
        <Tile label="Employee code" value={dash(p.employee_code)} />
        <Tile label="Qualification" value={dash(d?.qualification)} />
        <Tile label="Experience" value={dash(d?.experience)} />
        <Tile label="City / State" value={[p.city, d?.state].filter(Boolean).join(", ") || "—"} icon={MapPin} />
      </div>
      {d?.address && <Tile label="Address" value={d.address} />}

      <div className="rounded-xl border border-slate-800 bg-[#0D172A] p-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-400">Family &amp; emergency contact</p>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
          {[["Father", d?.father_name], ["Mother", d?.mother_name], ["Spouse", d?.spouse_name],
            ["Emergency contact", d?.emergency_name], ["Relationship", d?.emergency_relation], ["Emergency phone", d?.emergency_phone]].map(([l, v]) => (
            <div key={l}><span className="text-slate-500">{l}</span><p className="mt-0.5 text-white">{dash(v)}</p></div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Chips title="Hobbies" list={d?.hobbies} tone="border-blue-500/30 bg-blue-500/15 text-blue-200" />
        <Chips title="Interests" list={d?.interests} tone="border-emerald-500/30 bg-emerald-500/15 text-emerald-200" />
        <Chips title="Software & skills" list={d?.skills} tone="border-violet-500/30 bg-violet-500/15 text-violet-200" />
        <Chips title="Languages" list={d?.languages} tone="border-amber-500/30 bg-amber-500/15 text-amber-200" />
        <Chips title="Favourite sports" list={d?.favourite_sports} tone="border-pink-500/30 bg-pink-500/15 text-pink-200" />
      </div>
      {extra.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0D172A] p-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-blue-400">More from the uploaded sheet</p>
          <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">{extra.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="mt-0.5 break-words text-white">{v}</dd></div>)}</dl>
        </div>
      )}
      {me?.role === "hr" && p.role !== "admin" && p.role !== "hr" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-[#0D172A] p-4">
          <button type="button" onClick={resetPassword} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500 hover:text-white"><KeyRound size={14} /> Reset password</button>
          <p className="text-xs text-slate-400">Forgot their password? Make a new temporary one (they must change it at next sign-in).</p>
          {newPassword && <p className="w-full rounded-lg bg-amber-500/10 p-3 text-xs text-amber-100">New temporary password for {nm(p)}: <code className="rounded bg-slate-900 px-2 py-1 text-sm text-emerald-300">{newPassword}</code> (shown once)</p>}
        </div>
      )}
      {!d && <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">This person has not filled in the personal details form yet (accounts created before invitations existed).</p>}
      {p.about && <Tile label="About" value={p.about} />}
    </div>
  );
}
