// What the HR sheet may contain, how a column heading is matched to a field, and how a row is cleaned before upload.
// (The Edge Function checks everything again; this only makes the preview honest and catches mistakes early.)

// type: text | email | date | phone | list | role | secret
export const FIELDS = [
  { key: "email", label: "E-mail", required: true, type: "email", alias: ["email", "emailaddress", "emailid", "mailid", "gmail", "workemail", "officialemail", "yourmail", "mail"] },
  { key: "full_name", label: "Full name", required: true, alias: ["fullname", "name", "employeename", "yourname", "nameofemployee", "candidatename", "staffname"] },
  { key: "role", label: "Role", type: "role", alias: ["role", "yourrole", "accesslevel", "userrole"] },
  { key: "designation", label: "Designation / job title", alias: ["designation", "position", "jobtitle", "jobrole", "currentdesignation"] },
  { key: "department", label: "Department", alias: ["department", "dept", "team", "division"] },
  { key: "phone", label: "Phone number", type: "phone", alias: ["phonenumber", "phone", "mobile", "mobilenumber", "contactnumber", "whatsappnumber", "mobileno", "phoneno", "contactno"] },
  { key: "date_of_birth", label: "Date of birth", type: "date", alias: ["dateofbirth", "dob", "birthdate", "birthday", "dobddmmyyyy"] },
  { key: "gender", label: "Gender", alias: ["gender", "sex"] },
  { key: "marital_status", label: "Marital status", alias: ["maritalstatus", "married"] },
  { key: "blood_group", label: "Blood group", alias: ["bloodgroup", "bloodtype"] },
  { key: "qualification", label: "Qualification", alias: ["qualification", "education", "highestqualification", "degree"] },
  { key: "experience", label: "Experience", alias: ["experience", "totalexperience", "workexperience", "yearsofexperience"] },
  { key: "father_name", label: "Father's name", alias: ["fathername", "fathersname", "nameoffather"] },
  { key: "mother_name", label: "Mother's name", alias: ["mothername", "mothersname", "nameofmother"] },
  { key: "spouse_name", label: "Spouse name", alias: ["spousename", "spousesname", "husbandname", "wifename", "partnername"] },
  { key: "emergency_name", label: "Emergency contact name", alias: ["emergencycontactname", "emergencyname", "emergencycontactperson", "emergencycontact"] },
  { key: "emergency_relation", label: "Emergency contact relation", alias: ["emergencycontactrelation", "emergencyrelation", "relationwithemergencycontact", "relationship"] },
  { key: "emergency_phone", label: "Emergency contact phone", type: "phone", alias: ["emergencycontactnumber", "emergencyphone", "emergencycontactphone", "emergencynumber", "emergencycontactno"] },
  { key: "address", label: "Address", alias: ["address", "currentaddress", "residentialaddress", "homeaddress"] },
  { key: "city", label: "City", alias: ["city", "town", "currentcity"] },
  { key: "state", label: "State", alias: ["state", "province"] },
  { key: "languages", label: "Languages", type: "list", alias: ["languages", "languagesknown", "languagesspoken", "language"] },
  { key: "hobbies", label: "Hobbies", type: "list", alias: ["hobbies", "hobby", "yourhobbies"] },
  { key: "interests", label: "Interests", type: "list", alias: ["interests", "interest", "areasofinterest", "yourinterests"] },
  { key: "favourite_sports", label: "Favourite sports", type: "list", alias: ["favouritesports", "favoritesports", "favouritesport", "favoritesport", "sports", "sportsyoulike"] },
  { key: "skills", label: "Skills", type: "list", alias: ["skills", "skillset", "softwareskills", "keyskills"] },
  { key: "about", label: "About", alias: ["about", "aboutyou", "aboutyourself", "bio", "introduction"] },
  { key: "password", label: "Password (optional)", type: "secret", alias: ["password", "temporarypassword", "initialpassword"] },
];
export const FIELD_BY_KEY = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
export const EXTRA = "__extra";     // keep the column's answer as extra information on the person
export const IGNORE = "__ignore";   // do not import this column

const norm = (h) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

// One field per column: an exact heading match wins; a longer heading that contains a long alias is the fallback.
export function autoMap(headers) {
  const best = {}; // field -> { col, score }
  headers.forEach((h, col) => {
    const n = norm(h);
    for (const f of FIELDS) for (const a of f.alias) {
      const score = n === a ? 100 + a.length : a.length >= 6 && n.includes(a) ? a.length : 0;
      if (score && (!best[f.key] || score > best[f.key].score)) best[f.key] = { col, score };
    }
  });
  const map = headers.map(() => EXTRA);
  const taken = new Set();
  Object.entries(best).sort((a, b) => b[1].score - a[1].score).forEach(([key, { col }]) => { if (!taken.has(col)) { map[col] = key; taken.add(col); } });
  headers.forEach((h, col) => { if (map[col] === EXTRA && /^(timestamp|submitted|response)/i.test(h.trim())) map[col] = IGNORE; });
  return map;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const iso = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : "");
// ISO, 03/02/1995 (day first, the way India writes it; month first only when the first number is above 12), "3 Feb 1995"
export function cleanDate(v) {
  const t = v.trim(); if (!t) return "";
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return iso(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/);
  if (m) { let [a, b, y] = [+m[1], +m[2], +m[3]]; if (y < 100) y += y > 30 ? 1900 : 2000; return a > 12 ? iso(y, b, a) : b > 12 ? iso(y, a, b) : iso(y, b, a); }
  m = t.match(/^(\d{1,2})\s+([A-Za-z]{3,})[a-z]*\.?,?\s+(\d{4})/); if (m) return iso(+m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
  m = t.match(/^([A-Za-z]{3,})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/); if (m) return iso(+m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]);
  return "";
}

export const ROLE_OPTIONS = [["employee", "Employee"], ["team_lead", "Team Lead"], ["project_manager", "Project Manager"], ["qc", "QC (Quality Control)"], ["client", "Client"]];
export function cleanRole(v, fallback) {
  const t = v.toLowerCase().replace(/[^a-z]/g, "");
  if (!t) return { role: fallback };
  if (/^(admin|administrator|hr|humanresources?)/.test(t)) return { error: "Admin and HR accounts cannot be created from a sheet." };
  if (/teamlead|teamleader|^tl$/.test(t)) return { role: "team_lead" };
  if (/projectmanager|^pm$|manager/.test(t)) return { role: "project_manager" };
  if (/^qc|quality/.test(t)) return { role: "qc" };
  if (/client|customer/.test(t)) return { role: "client" };
  if (/employee|engineer|drafter|designer|cad|staff|executive|associate|trainee|intern/.test(t)) return { role: "employee" };
  return { role: fallback, note: `Role "${v}" is not a QUADE role, used ${fallback.replace("_", " ")} instead.` };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// headers/rows from the sheet + map (one entry per column) -> [{ row: payload, issues: [], notes: [] }]
export function buildRows(headers, rows, map, defaultRole = "employee") {
  const seen = new Set();
  return rows.map((cells, i) => {
    const row = { extra: {} }; const issues = []; const notes = [];
    cells.forEach((raw, col) => {
      const key = map[col]; const v = (raw || "").trim();
      if (!v || key === IGNORE) return;
      if (key === EXTRA) { row.extra[headers[col]] = v; return; }
      const f = FIELD_BY_KEY[key]; if (!f) return;
      if (f.type === "email") row[key] = v.toLowerCase();
      else if (f.type === "date") { const d = cleanDate(v); if (d) row[key] = d; else notes.push(`${f.label} "${v}" not understood`); }
      else if (f.type === "role") { const r = cleanRole(v, defaultRole); if (r.error) issues.push(r.error); else { row.role = r.role; if (r.note) notes.push(r.note); } }
      else if (f.type === "list") row[key] = v.split(/[,;\n/]+/).map((x) => x.trim()).filter(Boolean).join(", ");
      else row[key] = v;
    });
    if (!row.role) row.role = defaultRole;
    if (!row.email) issues.push("E-mail is missing."); else if (!EMAIL_RE.test(row.email)) issues.push("E-mail is not valid.");
    else if (seen.has(row.email)) issues.push("Same e-mail appears twice in the sheet."); else seen.add(row.email);
    if (!row.full_name || row.full_name.length < 2) issues.push("Name is missing.");
    return { line: i + 2, row, issues, notes };
  });
}

// A blank sheet HR can fill in (or use as a guide for the Google Form questions).
export const TEMPLATE_HEADERS = ["Full Name", "Email Address", "Role", "Department", "Phone Number", "Date of Birth", "Gender", "Marital Status", "Blood Group", "Qualification", "Experience",
  "Father's Name", "Mother's Name", "Emergency Contact Name", "Emergency Contact Relation", "Emergency Contact Phone", "Address", "City", "State", "Languages", "Hobbies", "Interests", "Favourite Sports", "Skills", "About You"];
export const TEMPLATE_SAMPLE = ["Asha Raman", "asha@gmail.com", "Employee", "CAD Drafting", "9876543210", "1995-02-03", "Female", "Single", "O+", "B.E / B.Tech", "3 - 5 years",
  "Raman K", "Lakshmi R", "Raman K", "Father", "9876500000", "12 Park Street", "Chennai", "Tamil Nadu", "English, Tamil", "Reading, Music", "CAD / BIM", "Cricket, Badminton", "AutoCAD, Revit", "Loves clean drawings."];
