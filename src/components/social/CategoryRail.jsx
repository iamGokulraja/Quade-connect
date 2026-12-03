// Instagram-style "highlights" row: a round gradient ring per category. Shared by Spotlight and My Moments.
const RINGS = [
  "from-pink-500 via-rose-500 to-orange-400",
  "from-violet-500 via-fuchsia-500 to-pink-500",
  "from-sky-400 via-blue-500 to-indigo-500",
  "from-emerald-400 via-teal-500 to-cyan-500",
  "from-amber-400 via-orange-500 to-red-500",
  "from-cyan-400 via-sky-500 to-blue-600",
  "from-fuchsia-500 via-purple-500 to-indigo-500",
  "from-lime-400 via-emerald-500 to-teal-500",
  "from-rose-400 via-pink-500 to-violet-500",
];
export const ringFor = (i) => RINGS[i % RINGS.length];

// items: [{ key, label, icon }]; the first one is normally "All".
export default function CategoryRail({ items, value, onChange }) {
  return (
    <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Categories">
      {items.map((it, i) => {
        const on = value === it.key;
        const Icon = it.icon;
        return (
          <button key={it.key || "all"} role="tab" aria-selected={on} onClick={() => onChange(it.key)} className="group flex w-[72px] shrink-0 flex-col items-center gap-1.5 outline-none">
            <span className={`rounded-full bg-gradient-to-tr p-[3px] transition ${ringFor(i)} ${on ? "scale-105 opacity-100 shadow-lg" : "opacity-60 group-hover:opacity-100"}`}>
              <span className="grid h-14 w-14 place-items-center rounded-full bg-[#0B1120] text-white ring-2 ring-[#0B1120]"><Icon size={22} /></span>
            </span>
            <span className={`line-clamp-2 text-center text-[11px] font-medium leading-tight ${on ? "text-white" : "text-slate-400"}`}>{it.label}</span>
          </button>
        );
      })}
    </div>
  );
}
