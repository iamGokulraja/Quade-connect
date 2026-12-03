// Edge Function: bulk-create-users  (active HR accounts only)
// Creates login accounts from the rows of an uploaded Excel / CSV sheet. No e-mail is sent: every new person gets a
// temporary password (shown once to HR) and must choose their own at first sign-in.
//
//   Deploy:   supabase functions deploy bulk-create-users --no-verify-jwt
//   Secrets:  none needed (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are provided automatically).
//
// POST body:
//   { action: "create", rows: [ { email, full_name, role?, password?, phone?, date_of_birth?, department?, ... } ] }   (max 40 rows)
//   { action: "reset_password", user_id }   -> new temporary password for a person who forgot theirs
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

const ROLES = ["employee", "team_lead", "project_manager", "qc", "client"];   // HR can never create Admin / HR accounts
const MAX_ROWS = 40;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+()\- ]{7,20}$/;
const LISTS = { languages: "language", hobbies: "hobby", interests: "interest", skills: "skill" } as const;
const PICK = { gender: "gender", marital_status: "marital_status", blood_group: "blood_group", qualification: "qualification", experience: "experience", emergency_relation: "relation" } as const;

const s = (v: unknown, max = 300) => { const t = String(v ?? "").trim(); return t ? t.slice(0, max) : null; };
const list = (v: unknown, max = 12) => (Array.isArray(v) ? v : String(v ?? "").split(/[,;\n/]+/)).map((x) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, max);

// 12 characters, no look-alike letters, always with upper, lower, digit and a symbol.
function tempPassword(): string {
  const pick = (chars: string) => chars[crypto.getRandomValues(new Uint32Array(1))[0] % chars.length];
  const all = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const out = [pick("ABCDEFGHJKLMNPQRSTUVWXYZ"), pick("abcdefghijkmnpqrstuvwxyz"), pick("23456789"), pick("@#$%")];
  while (out.length < 12) out.push(pick(all));
  for (let i = out.length - 1; i > 0; i -= 1) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) throw new HttpError(500, "Supabase server configuration is incomplete.");
    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

    const bearer = req.headers.get("Authorization") ?? "";
    if (!bearer.startsWith("Bearer ")) throw new HttpError(401, "Please sign in again.");
    const { data: { user: caller }, error: authErr } = await admin.auth.getUser(bearer.slice(7));
    if (authErr || !caller) throw new HttpError(401, "Your login session is not valid. Please sign in again.");
    const { data: me } = await admin.from("profiles").select("id, role, is_active").eq("id", caller.id).maybeSingle();
    if (!me || me.is_active === false || me.role !== "hr") throw new HttpError(403, "Only an active HR account can add people.");

    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "create");
    const audit = (row: Record<string, unknown>) => admin.from("user_audit_log").insert({ actor_id: me.id, ...row });

    if (action === "reset_password") {
      const { data: t } = await admin.from("profiles").select("id, email, role").eq("id", String(body.user_id ?? "")).maybeSingle();
      if (!t) throw new HttpError(404, "Person not found.");
      if (t.role === "admin" || t.role === "hr") throw new HttpError(403, "Admin and HR passwords cannot be reset here.");
      const password = tempPassword();
      const { error } = await admin.auth.admin.updateUserById(t.id, { password });
      if (error) throw new HttpError(400, error.message);
      await admin.from("profiles").update({ must_change_password: true }).eq("id", t.id);
      await audit({ target_id: t.id, target_email: t.email, action: "password_reset", details: {} });
      return json({ success: true, email: t.email, password });
    }

    if (action !== "create") throw new HttpError(400, "Unknown action.");
    const rows: Record<string, unknown>[] = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) throw new HttpError(400, "No rows were sent.");
    if (rows.length > MAX_ROWS) throw new HttpError(400, `Send at most ${MAX_ROWS} people at a time.`);

    // known dropdown values, so what we store matches what the profile form offers later
    const { data: opts } = await admin.from("profile_options").select("kind, value").eq("is_active", true);
    const options = (kind: string) => (opts ?? []).filter((o) => o.kind === kind).map((o) => o.value as string);
    const matchOption = (kind: string, raw: string | null) => {
      if (!raw) return null;
      const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9+]/g, "");
      const key = norm(raw.replace(/positive/i, "+").replace(/negative/i, "-"));
      return options(kind).find((o) => norm(o) === key) ?? raw;
    };
    const newOptions = new Map<string, { kind: string; value: string }>();

    const results: Record<string, unknown>[] = [];
    for (const r of rows) {
      const email = String(r.email ?? "").trim().toLowerCase();
      const out: Record<string, unknown> = { email, name: s(r.full_name, 80) };
      const warnings: string[] = [];
      let userId: string | null = null;
      try {
        if (!email || email.length > 254 || !EMAIL_RE.test(email)) throw new Error("Not a valid e-mail address.");
        const name = s(r.full_name, 80);
        if (!name || name.length < 2) throw new Error("Name is missing.");
        const roleRaw = String(r.role ?? "employee").trim().toLowerCase() || "employee";
        if (!ROLES.includes(roleRaw)) throw new Error("This role cannot be created from a sheet.");

        const { data: existing } = await admin.from("profiles").select("id").ilike("email", email).maybeSingle();
        if (existing) { results.push({ ...out, status: "skipped", message: "Already has an account." }); continue; }

        let phone = s(r.phone, 20);
        if (phone && !PHONE_RE.test(phone)) { warnings.push("phone ignored (not a valid number)"); phone = null; }
        let dob = s(r.date_of_birth, 10);
        if (dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(Date.parse(dob)))) { warnings.push("birth date ignored (not a valid date)"); dob = null; }
        let emPhone = s(r.emergency_phone, 20);
        if (emPhone && !PHONE_RE.test(emPhone)) { warnings.push("emergency phone ignored"); emPhone = null; }

        const given = String(r.password ?? "").trim();
        const password = given.length >= 8 ? given : tempPassword();
        const { data: created, error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
        if (cErr || !created.user) {
          if (/already|registered|exists/i.test(cErr?.message ?? "")) { results.push({ ...out, status: "skipped", message: "Already has a login." }); continue; }
          throw new Error(cErr?.message ?? "The account could not be created.");
        }
        userId = created.user.id;

        const profile = {
          email, full_name: name, role: roleRaw, phone, date_of_birth: dob, city: s(r.city, 60), department: s(r.department, 80), designation: s(r.designation, 80),
          about: s(r.about, 300), is_active: true, onboarding_completed: true, must_change_password: true,
        };
        const { data: upd, error: uErr } = await admin.from("profiles").update(profile).eq("id", userId).select("id");
        if (uErr) throw new Error(/must_change_password|department|designation/.test(uErr.message)
          ? "The database is not updated yet. Run the latest SQL (Part 8) in Supabase and try again." : uErr.message);
        if (!upd || upd.length === 0) {
          const { error: iErr } = await admin.from("profiles").insert({ id: userId, ...profile });
          if (iErr) throw new Error(iErr.message);
        }

        const lists: Record<string, string[]> = {};
        for (const [field, kind] of Object.entries(LISTS)) {
          lists[field] = list(r[field]);
          for (const v of lists[field]) if (!options(kind).some((o) => o.toLowerCase() === v.toLowerCase())) newOptions.set(`${kind}:${v.toLowerCase()}`, { kind, value: v });
        }
        const extra = r.extra && typeof r.extra === "object" ? Object.fromEntries(Object.entries(r.extra as Record<string, unknown>).slice(0, 60).map(([k, v]) => [String(k).slice(0, 80), String(v ?? "").slice(0, 500)])) : {};
        const details = {
          user_id: userId,
          gender: matchOption(PICK.gender, s(r.gender, 40)), marital_status: matchOption(PICK.marital_status, s(r.marital_status, 40)),
          blood_group: matchOption(PICK.blood_group, s(r.blood_group, 10)), qualification: matchOption(PICK.qualification, s(r.qualification, 60)),
          experience: matchOption(PICK.experience, s(r.experience, 60)),
          father_name: s(r.father_name, 80), mother_name: s(r.mother_name, 80), spouse_name: s(r.spouse_name, 80),
          emergency_name: s(r.emergency_name, 80), emergency_relation: matchOption(PICK.emergency_relation, s(r.emergency_relation, 40)), emergency_phone: emPhone,
          address: s(r.address, 300), state: s(r.state, 60), ...lists, favourite_sports: list(r.favourite_sports), extra, updated_at: new Date().toISOString(),
        };
        const { error: dErr } = await admin.from("employee_details").upsert(details, { onConflict: "user_id" });
        if (dErr) throw new Error(dErr.message);

        await audit({ target_id: userId, target_email: email, action: "bulk_created", details: { role: roleRaw } });
        results.push({ ...out, status: "created", role: roleRaw, password, message: warnings.length ? `Created; ${warnings.join(", ")}.` : "Created." });
      } catch (e) {
        if (userId) {                      // never leave a half-created login behind
          await admin.auth.admin.deleteUser(userId);
          await admin.from("profiles").delete().eq("id", userId);
        }
        results.push({ ...out, status: "failed", message: e instanceof Error ? e.message : "Could not create this account." });
      }
    }

    // new hobbies / interests / skills / languages from the sheet become options, so the person's own profile form accepts them
    if (newOptions.size) await admin.from("profile_options").upsert([...newOptions.values()].filter((o) => o.value.length <= 60), { onConflict: "kind,value", ignoreDuplicates: true });

    return json({ success: true, results });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error("bulk-create-users:", e);
    return json({ error: e instanceof Error ? e.message : "Unexpected error." }, 500);
  }
});
