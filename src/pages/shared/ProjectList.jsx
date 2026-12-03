import { useState } from "react";
import { Link } from "react-router-dom";
import { FolderKanban, MessageCircle } from "lucide-react";

import { ROLE_BASE } from "../../lib/constants";
import { fmtDate, taskStats } from "../../lib/utils";
import { useMe, useWorkData } from "../../hooks/queries";
import { useBoards, useGroups } from "../../hooks/boards";
import { boardPerms, taskPerms } from "../../lib/board";
import { useScope } from "../../hooks/scope";
import { useProjectChatUnread } from "../../hooks/projectChat";
import ProjectChats from "../../components/work/ProjectChats";
import BoardTable from "../../components/board/BoardTable";
import TaskModal from "../../components/board/TaskModal";
import { Badge, Card, Empty, ErrorBox, Loading, Page, Priority } from "../../components/ui";

// Team Lead: "Projects & Tasks".  Employee: "My Work" = assigned projects + all my tasks in one place.
// Boards and tasks are created inside a project (see ProjectWorkspace).
export default function ProjectList() {
  const { data: me } = useMe();
  const d = useWorkData();
  const boards = useBoards().data || [];
  const groups = useGroups().data || [];
  const scope = useScope(me, d);
  const isLead = me.role === "team_lead";
  const [tab, setTab] = useState("projects");
  const [open, setOpen] = useState(null);
  const [chatProject, setChatProject] = useState(null); // project whose group chat to open first
  const chatUnread = useProjectChatUnread(me.role === "employee" || me.role === "team_lead");
  const base = ROLE_BASE[me.role];

  const openProject = open && scope.projects.find((p) => p.id === open.project_id);

  return (
    <Page
      eyebrow="Workspace"
      title={isLead ? "Projects & Tasks" : "My Work"}
      subtitle={isLead ? "Projects assigned to the teams you lead. Open a project to manage boards and see who is working on what." : "Open an assigned project, add a board inside it and add tasks. Tasks and sub-tasks you add stay in the project, so your Team Lead and Project Manager can follow your work."}
    >
      <ErrorBox error={d.error} />

      <div className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-[#0D172A] p-1">
        {[["projects", "Projects"], ...(!isLead ? [["tasks", "All my tasks"]] : []), ["chats", "Project chats"]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-md px-4 py-1.5 text-sm ${tab === k ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
            {k === "chats" && <MessageCircle size={14} />}{l}
            {k === "chats" && chatUnread.total > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">{chatUnread.total > 99 ? "99+" : chatUnread.total}</span>}
          </button>
        ))}
      </div>

      {tab === "chats" ? (
        scope.projects.length === 0
          ? <Card><Empty icon={FolderKanban} title="No projects assigned yet" text="When a Project Manager assigns your team to a project its group chat will appear here." /></Card>
          : <ProjectChats key={chatProject || "all"} projects={scope.projects.filter((p) => !scope.legacyIds.has(p.id))} initialProjectId={chatProject} />
      ) : (
      <Card>
        {d.isLoading ? (
          <Loading />
        ) : scope.projects.length === 0 ? (
          <Empty icon={FolderKanban} title="No projects assigned yet" text="When a Project Manager assigns your team to a project it will appear here." />
        ) : tab === "tasks" && !isLead ? (
          <BoardTable tasks={scope.own} boards={boards} projects={scope.projects} sectionBy="project" me={me} teams={d.teams} people={d.people} onOpen={setOpen} />
        ) : (
          <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 lg:grid-cols-2 2xl:grid-cols-3">
            {scope.projects.map((p) => {
              const s = taskStats(scope.own.filter((t) => t.project_id === p.id));
              const count = boards.filter((b) => b.board_type === "project" && b.project_id === p.id).length;
              const pct = s.total ? Math.round((s.completed / s.total) * 100) : 0;
              const legacy = scope.legacyIds.has(p.id);
              return (
                <article key={p.id} className="flex flex-col rounded-2xl border border-slate-700/70 bg-[#0D172A] p-5 transition hover:border-blue-500/40">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`${base}/projects/${p.id}`} className="min-w-0 text-base font-semibold leading-snug text-white hover:text-blue-300">{p.name}</Link>
                    <Priority value={p.priority} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <Badge status={p.status} />
                    <span>Due {fmtDate(p.due_date)}</span>
                    {legacy && <span title="You moved to another team. You keep this project and your boards here." className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">Previous team</span>}
                  </div>
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs"><span className="text-slate-400">{s.completed}/{s.total} tasks done</span><span className="font-semibold text-white">{pct}%</span></div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-[#111C32] py-2"><p className="text-base font-bold text-white">{count}</p><p className="text-slate-500">Boards</p></div>
                    <div className="rounded-lg bg-[#111C32] py-2"><p className={`text-base font-bold ${s.onHold ? "text-orange-400" : "text-white"}`}>{s.onHold}</p><p className="text-slate-500">Blocked</p></div>
                    <div className="rounded-lg bg-[#111C32] py-2"><p className={`text-base font-bold ${s.overdue ? "text-red-400" : "text-white"}`}>{s.overdue}</p><p className="text-slate-500">Overdue</p></div>
                  </div>
                  <div className="mt-5 flex items-center gap-2 pt-1">
                    <Link to={`${base}/projects/${p.id}`} className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-center text-sm font-semibold text-white hover:bg-blue-700">Open</Link>
                    {!legacy && (
                      <button onClick={() => { setChatProject(p.id); setTab("chats"); }} title="Open project group chat" aria-label={`Open ${p.name} group chat`}
                        className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800">
                        <MessageCircle size={15} /> Chat
                        {chatUnread.perProject[p.id] > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">{chatUnread.perProject[p.id]}</span>}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Card>
      )}

      {open && openProject && (
        <TaskModal task={open} project={openProject} board={boards.find((b) => b.id === open.board_id)} groups={groups}
          allTasks={d.tasks} me={me} people={d.people}
          canManage={taskPerms(open, me, boards.find((b) => b.id === open.board_id)).edit}
          readOnly={!boardPerms(boards.find((b) => b.id === open.board_id), me).canAdd} onClose={() => setOpen(null)} />
      )}
    </Page>
  );
}
