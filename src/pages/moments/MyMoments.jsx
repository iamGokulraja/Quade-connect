import { useState } from "react";
import { Award, Camera, Heart, PartyPopper, Plus, Rocket, Star, Target, TrendingUp, Users, LayoutGrid, Lock } from "lucide-react";

import { MOMENT_CATEGORIES } from "../../lib/moments";
import { roleLabel } from "../../hooks/spotlight";
import { useMe } from "../../hooks/queries";
import { useMyProfile } from "../../hooks/profile";
import { useMoments, useMomentStats } from "../../hooks/moments";
import { ErrorBox, Loading } from "../../components/ui";
import Avatar from "../../components/spotlight/Avatar";
import CategoryRail from "../../components/social/CategoryRail";
import MomentTile from "../../components/moments/MomentTile";
import MomentModal from "../../components/moments/MomentModal";
import MomentViewer from "../../components/moments/MomentViewer";

const ICONS = {
  "": LayoutGrid, "Team Moments": Users, "Team Celebration": PartyPopper, "Project Achievement": Rocket, Appreciation: Heart,
  "Awards & Rewards": Award, Promotion: TrendingUp, "Goal Achieved": Target, Motivation: Star,
};
const RAIL = [{ key: "", label: "All" }, ...MOMENT_CATEGORIES.map((c) => ({ key: c, label: c }))].map((c) => ({ ...c, icon: ICONS[c.key] }));

const Count = ({ value, label }) => (
  <div className="text-center"><p className="text-xl font-extrabold text-white">{value ?? 0}</p><p className="text-xs text-slate-400">{label}</p></div>
);

// My Moments: a private, profile-style gallery of the person's own highlights.
export default function MyMoments() {
  const { data: me } = useMe();
  const { data: profile } = useMyProfile(!!me);
  const [category, setCategory] = useState("");
  const [form, setForm] = useState(null);        // null | { moment? }
  const [viewing, setViewing] = useState(null);
  const feed = useMoments(category);
  const stats = useMomentStats();
  if (!me) return <Loading />;

  const items = feed.data?.pages.flat() || [];
  const openAdd = () => setForm({});
  // Keep the open viewer in sync after an edit / refetch
  const current = viewing && (items.find((m) => m.id === viewing.id) || viewing);
  const name = profile?.full_name || me.full_name;

  return (
    <div className="min-h-screen bg-[#0B1120] p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="overflow-hidden rounded-3xl border border-slate-700/70 bg-[#111C32]">
          <div className="h-24 bg-gradient-to-r from-orange-500/70 via-pink-500/60 to-violet-600/70 md:h-32" />
          <div className="px-5 pb-6 md:px-8">
            <div className="-mt-12 flex flex-wrap items-end justify-between gap-4">
              <Avatar name={name} path={profile?.avatar_path} size={96} ring />
              <button onClick={openAdd} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-pink-500 to-violet-600 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:brightness-110"><Plus size={17} /> Share a moment</button>
            </div>
            <h1 className="mt-4 text-2xl font-extrabold text-white">{name}</h1>
            <p className="text-sm text-slate-400">{roleLabel(me.role)} · My Moments</p>
            <div className="mt-5 flex gap-8 border-t border-slate-700/60 pt-5">
              <Count value={stats.data?.total} label="Moments" />
              <Count value={stats.data?.celebrations} label="Celebrations" />
              <Count value={stats.data?.appreciations} label="Appreciations" />
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500"><Lock size={12} /> Your moments are private. Only you can see them.</p>
          </div>
        </section>

        <CategoryRail items={RAIL} value={category} onChange={setCategory} />

        <section>
          {feed.isLoading && <Loading />}
          <ErrorBox error={feed.error} />
          {!feed.isLoading && !feed.error && items.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-700 bg-[#111C32] p-12 text-center">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-orange-500/20 to-pink-500/20 text-pink-300"><Camera size={28} /></span>
              <p className="mt-4 text-lg font-bold text-white">{category ? `No “${category}” moments yet` : "No moments yet"}</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-400">Add a happy moment, a promotion, a goal reached or a bit of motivation.</p>
              <button onClick={openAdd} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-violet-600 px-5 py-3 text-sm font-bold text-white hover:brightness-110"><Plus size={16} /> Add moment</button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:gap-3">
            {items.map((m) => <MomentTile key={m.id} moment={m} onOpen={setViewing} />)}
          </div>
          {feed.hasNextPage && (
            <button onClick={() => feed.fetchNextPage()} disabled={feed.isFetchingNextPage}
              className="mx-auto mt-6 block rounded-xl border border-slate-600 px-6 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50">
              {feed.isFetchingNextPage ? "Loading…" : "Load more"}
            </button>
          )}
        </section>
      </div>

      {form && <MomentModal userId={me.id} moment={form.moment} defaultCategory={category} onClose={(saved) => { setForm(null); if (saved && form.moment) setViewing(null); }} />}
      {current && !form && <MomentViewer moment={current} onEdit={(moment) => setForm({ moment })} onClose={() => setViewing(null)} />}
    </div>
  );
}
