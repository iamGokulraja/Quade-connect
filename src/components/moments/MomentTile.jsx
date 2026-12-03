import { Images, Play } from "lucide-react";
import { fmtMomentDate } from "../../lib/moments";
import MediaThumb from "./MediaThumb";

// Colour per category (tag in the viewer, background of text-only tiles).
export const CATEGORY_PILL = {
  "Team Moments": "bg-sky-500/15 text-sky-300",
  "Team Celebration": "bg-orange-500/15 text-orange-300",
  "Project Achievement": "bg-emerald-500/15 text-emerald-300",
  Appreciation: "bg-pink-500/15 text-pink-300",
  "Awards & Rewards": "bg-amber-500/15 text-amber-300",
  Promotion: "bg-violet-500/15 text-violet-300",
  "Goal Achieved": "bg-teal-500/15 text-teal-300",
  Motivation: "bg-cyan-500/15 text-cyan-300",
};
const TEXT_TILE = {
  "Team Moments": "from-sky-600 to-indigo-700", "Team Celebration": "from-orange-500 to-pink-600", "Project Achievement": "from-emerald-500 to-teal-700",
  Appreciation: "from-pink-500 to-rose-700", "Awards & Rewards": "from-amber-500 to-orange-700", Promotion: "from-violet-500 to-purple-800",
  "Goal Achieved": "from-teal-500 to-cyan-700", Motivation: "from-cyan-500 to-blue-700",
};
export const sortedMedia = (m) => [...(m.moment_media || [])].sort((a, b) => a.created_at.localeCompare(b.created_at));

// One square tile in the profile-style grid. Hover shows the category and date.
export default function MomentTile({ moment, onOpen }) {
  const media = sortedMedia(moment);
  const first = media[0];
  return (
    <button onClick={() => onOpen(moment)} aria-label={`Open ${moment.category} moment`} className="group relative aspect-square overflow-hidden rounded-lg bg-slate-900 outline-none ring-sky-400 focus-visible:ring-2">
      {first ? (
        <MediaThumb path={first.storage_path} type={first.media_type} name={first.file_name} className="h-full w-full transition duration-300 group-hover:scale-105" />
      ) : (
        <div className={`grid h-full w-full place-items-center bg-gradient-to-br p-4 ${TEXT_TILE[moment.category] || TEXT_TILE["Team Moments"]}`}>
          <p className="line-clamp-6 text-center text-sm font-semibold leading-snug text-white">“{moment.caption}”</p>
        </div>
      )}
      {first?.media_type === "video" && <span className="absolute left-2 top-2 rounded-full bg-black/60 p-1.5 text-white"><Play size={12} fill="currentColor" /></span>}
      {media.length > 1 && <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[11px] font-semibold text-white"><Images size={12} /> {media.length}</span>}
      <span className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/75 via-transparent to-transparent p-3 text-left opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
        <span className="text-xs font-bold text-white">{moment.category}</span>
        <span className="text-[11px] text-slate-200">{fmtMomentDate(moment.moment_date)}</span>
      </span>
    </button>
  );
}
