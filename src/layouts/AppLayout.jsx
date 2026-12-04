import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Menu, X } from "lucide-react";

import { NAV } from "../config/nav";
import { accentForPath } from "../lib/accents";
import GlobalSearch from "../components/GlobalSearch";
import { ROLE_LABEL, profilePath } from "../lib/constants";
import { applyTheme } from "../lib/theme";
import { signOut } from "../lib/auth";
import { useMe } from "../hooks/queries";
import { useRealtimeSync } from "../hooks/realtime";
import NotificationBell from "../components/NotificationBell";
import ToastHost from "../components/ToastHost";
import { useChatUnread } from "../hooks/chat";
import { useMyProfile } from "../hooks/profile";
import Avatar from "../components/spotlight/Avatar";
import QUADEAssist from "../components/QUADEAssist";
import DailyQuotePopup from "../components/work/DailyQuotePopup";

// Sidebar item: a muted icon that lights up (glowing tile + accent bar) on the page you are in.
const linkCls = ({ isActive }) =>
  `group relative flex items-center gap-3 rounded-xl px-1.5 py-1.5 text-sm font-medium transition-all duration-200 sm:px-2 ${
    isActive ? "bg-white/[0.07] text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"
  }`;
const iconCls = (isActive, a) =>
  `grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-all duration-200 ${
    isActive ? `bg-gradient-to-br ${a.solid} text-white ${a.glow}` : `${a.tile} group-hover:brightness-125`
  }`;

// One sidebar layout for every role. Menus come from config/nav.js.
export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { data: me } = useMe();
  const [busy, setBusy] = useState(false);
  const [mobileNavPath, setMobileNavPath] = useState(null);
  const mobileNavOpen = mobileNavPath === location.pathname;
  useRealtimeSync(!!me && me.role !== "client");
  const chatUnread = useChatUnread(!!me && me.role !== "client");

  const { data: profile } = useMyProfile(!!me);
  // Follow the theme saved in the profile (a new device starts from the browser's own choice until this loads).
  useEffect(() => { if (profile?.theme) applyTheme(profile.theme); }, [profile?.theme]);

  const name = profile?.full_name || me?.full_name || me?.email || "User";

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const onKeyDown = (event) => { if (event.key === "Escape") setMobileNavPath(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen]);

  const logout = async () => {
    setBusy(true);
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (err) {
      window.alert(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-[#0B1120] text-slate-100">
      {mobileNavOpen && <button type="button" aria-label="Close navigation" onClick={() => setMobileNavPath(null)} className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-[2px] sm:hidden" />}
      <aside id="primary-navigation" aria-label="Primary navigation" className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(19rem,88vw)] shrink-0 flex-col overflow-y-auto border-r border-blue-900/40 bg-[#101B35] px-4 py-5 shadow-2xl transition-transform duration-200 [scrollbar-width:thin] sm:sticky sm:top-0 sm:z-30 sm:h-screen sm:w-64 sm:translate-x-0 sm:px-4 sm:py-6 sm:shadow-none ${mobileNavOpen ? "visible translate-x-0" : "invisible -translate-x-full sm:visible sm:translate-x-0"}`}>
        <div className="mb-10 flex items-center justify-center gap-3 sm:justify-start">
          <img src="/quadelogo.png" alt="QUADE" className="h-10 w-10 shrink-0 object-contain" />
          <span className="hidden whitespace-nowrap text-sm font-bold tracking-wider text-white sm:block">
            QUADE CONNECT
          </span>
          <button type="button" onClick={() => setMobileNavPath(null)} aria-label="Close navigation" className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white sm:hidden"><X size={19} /></button>
        </div>

        {(NAV[me?.role] || []).map((section, i) => (
          <div key={section.title} className={i ? "mt-7" : ""}>
            <p className="mb-2.5 hidden items-center gap-3 px-2 text-[11px] font-bold uppercase tracking-[0.2em] text-blue-400/90 sm:flex">
              {section.title}
              <span className="h-px flex-1 bg-blue-900/50" />
            </p>
            {i > 0 && <div className="mx-2 mb-3 h-px bg-blue-900/40 sm:hidden" />}
            <nav className="grid gap-2" aria-label={section.title}>
              {section.items.map(({ label, to, icon: Icon, end, badge }) => {
                const a = accentForPath(to);
                return (
                  <NavLink key={to} to={to} end={end} title={label} onClick={() => setMobileNavPath(null)} className={linkCls}>
                    {({ isActive }) => (
                      <>
                        {isActive && <span className={`absolute -left-2 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full sm:-left-4 ${a.bar}`} />}
                        <span className={`${iconCls(isActive, a)} relative`}>
                          <Icon size={19} strokeWidth={isActive ? 2.3 : 1.9} />
                          {badge === "chat" && chatUnread > 0 && (
                            <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white sm:hidden">{chatUnread > 9 ? "9+" : chatUnread}</span>
                          )}
                        </span>
                        <span className={`hidden truncate sm:block ${isActive ? "font-semibold" : ""}`}>{label}</span>
                        {badge === "chat" && chatUnread > 0 && (
                          <span className="ml-auto hidden h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white sm:grid">{chatUnread > 99 ? "99+" : chatUnread}</span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        ))}

        <div className="mt-auto border-t border-blue-900/60 pt-5">
          <NavLink
            to={profilePath(me?.role)}
            onClick={() => setMobileNavPath(null)}
            title="My profile"
            className={({ isActive }) =>
              `mb-5 flex min-w-0 items-center justify-center gap-3 rounded-xl p-2 transition sm:justify-start ${isActive ? "bg-blue-600/20" : "hover:bg-white/[0.06]"}`}
          >
            {profile?.avatar_path ? (
              <Avatar name={name} path={profile.avatar_path} size={40} />
            ) : (
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-blue-400/30 bg-gradient-to-br from-blue-500 to-indigo-700 font-bold text-white">
                {name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="hidden min-w-0 sm:block">
              <strong className="block truncate text-sm text-white">{name}</strong>
              <small className="text-xs text-blue-400">{ROLE_LABEL[me?.role]} · View profile</small>
            </div>
          </NavLink>

          <button
            type="button"
            onClick={logout}
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#17243D] px-2 py-3 text-sm font-medium text-slate-300 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
          >
            <LogOut size={16} />
            <span className="hidden sm:inline">{busy ? "Signing out..." : "Logout"}</span>
          </button>
        </div>
      </aside>

      <main id="main-content" className="min-h-screen min-w-0 flex-1 bg-[#0B1120]">
        <a href="#page-content" className="skip-link">Skip to main content</a>
        {me && (
          <div className="sticky top-0 z-40 flex min-h-16 items-center gap-3 border-b border-slate-800/70 bg-[#0B1120]/95 px-3 py-2 backdrop-blur sm:px-5 md:px-8">
            <button type="button" aria-controls="primary-navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavPath(mobileNavOpen ? null : location.pathname)} aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-700 bg-[#111C32] text-slate-200 transition hover:border-sky-500/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:hidden">
              {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
            <GlobalSearch me={me} />
            {me.role !== "client" && <NotificationBell me={me} />}
          </div>
        )}
        <div id="page-content" tabIndex={-1} className="overflow-x-hidden">
          <Outlet />
        </div>
      </main>
      {me?.role === "employee" && <DailyQuotePopup employeeId={me.id} />}
      {me && <QUADEAssist me={me} />}
      <ToastHost />
    </div>
  );
}
