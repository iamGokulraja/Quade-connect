import { useRef, useState } from "react";
import {
  Award, CalendarDays, Camera, Heart, ImagePlus, LayoutGrid, Megaphone, Newspaper, PartyPopper, Search,
  SlidersHorizontal, TrendingUp, Trophy, Users, X,
} from "lucide-react";
import { useMe } from "../../hooks/queries";
import { Loading, ErrorBox, Empty, inputCls } from "../../components/ui";
import toast from "../../lib/toast";
import Avatar from "../../components/spotlight/Avatar";
import CreatePost from "../../components/spotlight/CreatePost";
import PostCard from "../../components/spotlight/PostCard";
import CategoryRail from "../../components/social/CategoryRail";
import { CATEGORIES, PHOTO_TYPES, uploadAvatar, useFeed, useAuthors, useSpotlightRefresh, roleLabel } from "../../hooks/spotlight";

const EMPTY = { q: "", category: "", author: "", from: "", to: "", sort: "newest" };
const ICONS = {
  "": LayoutGrid, "Company Events": CalendarDays, "Employee Achievements": Trophy, Promotions: TrendingUp, "Team Activities": Users,
  Celebrations: PartyPopper, "Work Anniversaries": Award, "Company Memories": Heart, "General Updates": Megaphone,
};
const RAIL = [{ key: "", label: "All" }, ...CATEGORIES.map((c) => ({ key: c, label: c }))].map((c) => ({ ...c, icon: ICONS[c.key] }));

// Filters live in one component, shown in the side column on wide screens and in a drawer on small ones.
function FilterPanel({ f, set, authors, meId, clear, filtered }) {
  const seg = (on) => `flex-1 rounded-lg px-3 py-2 text-sm font-medium transition ${on ? "bg-gradient-to-r from-pink-500 to-violet-500 text-white shadow" : "text-slate-300 hover:bg-white/[0.06]"}`;
  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-xl bg-[#0D172A] p-1">
        <button className={seg(f.author !== meId)} onClick={() => set({ author: "" })}>All posts</button>
        <button className={seg(f.author === meId)} onClick={() => set({ author: meId })}>My posts</button>
      </div>
      <select value={f.author} onChange={(e) => set({ author: e.target.value })} className={inputCls} aria-label="Author">
        <option value="">Everyone</option>
        {authors.filter((a) => a.is_active !== false).map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputCls} aria-label="From date" />
        <input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputCls} aria-label="To date" />
      </div>
      <select value={f.sort} onChange={(e) => set({ sort: e.target.value })} className={inputCls} aria-label="Sort">
        <option value="newest">Newest first</option>
        <option value="oldest">Oldest first</option>
      </select>
      {filtered && <button onClick={clear} className="text-xs font-semibold text-pink-400 hover:text-pink-300">Clear filters</button>}
    </div>
  );
}

export default function Spotlight() {
  const { data: me, isLoading, error } = useMe();
  const [f, setF] = useState(EMPTY);
  const feed = useFeed(f);
  const { data: authors = [] } = useAuthors();
  const refresh = useSpotlightRefresh();
  const avatarInput = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [composer, setComposer] = useState(false);
  const [drawer, setDrawer] = useState(false);

  if (isLoading) return <Loading />;
  if (error || !me) return <ErrorBox error={error || new Error("Could not load your profile.")} />;

  const mine = authors.find((a) => a.id === me.id);
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  const clear = () => setF({ ...EMPTY, sort: f.sort });
  const posts = feed.data?.pages.flat() || [];
  const filtered = JSON.stringify({ ...f, sort: "", category: "" }) !== JSON.stringify({ ...EMPTY, sort: "", category: "" }) || !!f.category;
  const first = me.full_name?.split(" ")[0] || "there";

  const changeAvatar = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      await uploadAvatar(me.id, mine?.avatar_path, file);
      toast.success("Profile photo updated.");
      refresh("sp-authors", "sp-feed", "my-profile");
    } catch (e) { toast.error(e.message || "Could not update the photo."); }
    finally { setUploading(false); if (avatarInput.current) avatarInput.current.value = ""; }
  };

  return (
    <div className="min-h-screen bg-[#0B1120] p-4 text-slate-100 md:p-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="bg-gradient-to-r from-pink-400 via-fuchsia-400 to-sky-400 bg-clip-text text-3xl font-extrabold text-transparent">QUADE Spotlight</h1>
            <p className="mt-1 text-sm text-slate-400">Wins, celebrations and moments from across the company.</p>
          </div>
          <button onClick={() => setDrawer(true)} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 lg:hidden"><SlidersHorizontal size={15} /> Filters</button>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <main className="min-w-0 space-y-5">
            <CategoryRail items={RAIL} value={f.category} onChange={(category) => set({ category })} />

            <section className="rounded-2xl border border-slate-700/70 bg-[#111C32] p-4">
              <div className="flex items-center gap-3">
                <Avatar name={me.full_name} path={mine?.avatar_path} size={44} ring />
                <button onClick={() => setComposer(true)} className="flex-1 rounded-full border border-slate-700 bg-[#0D172A] px-5 py-3 text-left text-sm text-slate-400 transition hover:border-pink-500/60 hover:text-slate-200">
                  Share something with the team, {first}…
                </button>
                <button onClick={() => setComposer(true)} aria-label="Add photos" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-pink-500 to-violet-600 text-white shadow-lg transition hover:brightness-110"><ImagePlus size={19} /></button>
              </div>
            </section>

            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-3.5 text-slate-500" />
              <input value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Search posts…" className={`${inputCls} !rounded-full !py-3 !pl-10`} />
            </div>

            {feed.isLoading && <Loading />}
            {feed.error && <ErrorBox error={feed.error} />}
            {!feed.isLoading && !feed.error && posts.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-700 bg-[#111C32]">
                <Empty icon={Newspaper} title={filtered ? "No posts match your filters" : "No posts yet"} text={filtered ? "Try clearing some filters." : "Be the first to share something."} />
              </div>
            )}
            {posts.map((p) => <PostCard key={p.id} post={p} me={me} authors={authors} />)}
            {feed.hasNextPage && (
              <button onClick={() => feed.fetchNextPage()} disabled={feed.isFetchingNextPage}
                className="w-full rounded-xl border border-slate-700 py-3 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50">
                {feed.isFetchingNextPage ? "Loading…" : "Load more"}
              </button>
            )}
          </main>

          <aside className="hidden space-y-4 lg:sticky lg:top-20 lg:block lg:self-start">
            <section className="overflow-hidden rounded-2xl border border-slate-700/70 bg-[#111C32] text-center">
              <div className="h-20 bg-gradient-to-r from-pink-500/70 via-fuchsia-500/50 to-sky-500/60" />
              <div className="-mt-10 px-4 pb-5">
                <div className="relative mx-auto w-fit">
                  <Avatar name={me.full_name} path={mine?.avatar_path} size={76} ring />
                  <button onClick={() => avatarInput.current?.click()} disabled={uploading} aria-label="Change profile photo"
                    className="absolute -bottom-1 -right-1 rounded-full bg-pink-500 p-1.5 text-white hover:bg-pink-600 disabled:opacity-50"><Camera size={13} /></button>
                  <input ref={avatarInput} type="file" hidden accept={PHOTO_TYPES.join(",")} onChange={(e) => changeAvatar(e.target.files?.[0])} />
                </div>
                <p className="mt-3 font-semibold text-white">{me.full_name}</p>
                <p className="text-xs text-slate-400">{mine?.designation || roleLabel(me.role)}</p>
                <button onClick={() => setComposer(true)} className="mt-4 w-full rounded-xl bg-gradient-to-r from-pink-500 to-violet-600 py-2.5 text-sm font-semibold text-white hover:brightness-110">Create post</button>
              </div>
            </section>
            <section className="rounded-2xl border border-slate-700/70 bg-[#111C32] p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white"><SlidersHorizontal size={15} className="text-pink-400" /> Filter feed</h3>
              <FilterPanel f={f} set={set} authors={authors} meId={me.id} clear={clear} filtered={filtered} />
            </section>
          </aside>
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 flex items-end bg-slate-950/70 lg:hidden" onClick={() => setDrawer(false)}>
          <div className="w-full rounded-t-3xl border-t border-slate-700 bg-[#111C32] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><strong className="text-white">Filter feed</strong><button onClick={() => setDrawer(false)} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-700"><X size={18} /></button></div>
            <FilterPanel f={f} set={set} authors={authors} meId={me.id} clear={clear} filtered={filtered} />
          </div>
        </div>
      )}

      {composer && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/70 p-4">
          <div className="my-8 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700 bg-[#111C32] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-700 px-5 py-4">
              <strong className="text-lg text-white">Create a post</strong>
              <button onClick={() => setComposer(false)} aria-label="Close" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-700 hover:text-white"><X size={18} /></button>
            </div>
            <CreatePost me={me} avatarPath={mine?.avatar_path} onDone={() => setComposer(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
