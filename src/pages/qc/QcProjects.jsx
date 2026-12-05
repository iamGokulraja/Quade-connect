import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FolderKanban, UserPlus, FileText, ArrowRight, Search } from "lucide-react";
import { Page, Card, Loading, Empty, Modal, Field, inputCls, btnPrimary, btnGhost } from "../../components/ui";
import { useMe, useProjects, usePeople, personName } from "../../hooks/queries";
import {
  useQcProjectAssignments, useQcDrawings, useQcPdfs,
  useQcRevisions, useQcPdfReviews, useQcMutations,
} from "../../hooks/qc";
import { ROLE_BASE } from "../../lib/constants";
import toast from "../../lib/toast";

export default function QcProjects() {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const base = ROLE_BASE[me?.role] || "/qc";
  const { data: projects = [], isLoading } = useProjects();
  const { data: peopleList = [], map: peopleMap = {} } = usePeople();
  const { data: assignments = [] } = useQcProjectAssignments();
  const { data: drawings = [] } = useQcDrawings();
  const { data: pdfs = [] } = useQcPdfs();
  const { data: revisions = [] } = useQcRevisions();
  const { data: reviews = [] } = useQcPdfReviews();
  const { assignQcProject } = useQcMutations();

  const [search, setSearch] = useState("");
  const [assignModal, setAssignModal] = useState(null);
  const [qcUserId, setQcUserId] = useState("");
  const [qcRole, setQcRole] = useState("qc_engineer");

  const qcUsers = useMemo(
    () => peopleList.filter((u) => ["qc", "admin"].includes(u.role)),
    [peopleMap]
  );

  const myProjects = useMemo(() => {
    const mine = new Set(assignments.filter((a) => a.qc_user_id === me?.id).map((a) => a.project_id));
    const list = me?.role === "admin" || me?.role === "hr" || mine.size === 0
      ? projects
      : projects.filter((p) => mine.has(p.id));
    return list.filter((p) => !search || p.name.toLowerCase().includes(search.toLowerCase()));
  }, [projects, assignments, me, search]);

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignModal || !qcUserId) return;
    try {
      await assignQcProject.mutateAsync({
        project_id: assignModal.id,
        qc_user_id: qcUserId,
        qc_role: qcRole,
        assigned_by: me?.id,
      });
      toast.success("QC engineer assigned to project.");
      setAssignModal(null);
      setQcUserId("");
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Page
      eyebrow="Quality Control"
      title="My QC Projects"
      subtitle="Select a project to inspect its drawings, PDF files, revisions, and quality reviews."
      actions={
        <div className="relative w-64">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <input className={`${inputCls} pl-9`} placeholder="Search projects..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      }
    >
      {isLoading ? <Loading text="Loading QC projects..." /> : myProjects.length === 0 ? (
        <Empty icon={FolderKanban} title="No QC projects found" text="Projects will appear here once created or assigned to your QC account." />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {myProjects.map((project) => {
            const pDrawings = drawings.filter((d) => d.project_id === project.id);
            const pPdfs = pdfs.filter((f) => f.project_id === project.id);
            const pRevs = revisions.filter((r) => r.project_id === project.id);
            const pReviews = reviews.filter((r) => r.project_id === project.id && r.status !== "draft");
            const pendingCount = pRevs.filter((r) => ["pending", "in_progress", "rework_submitted", "re_review"].includes(r.review_status)).length;
            const pAssigns = assignments.filter((a) => a.project_id === project.id);
            const avgDensity = pReviews.length
              ? (pReviews.reduce((s, r) => s + Number(r.error_density || 0), 0) / pReviews.length).toFixed(2)
              : "—";

            return (
              <Card key={project.id} className="flex flex-col justify-between">
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-white">{project.name}</h3>
                      <p className="mt-1 text-xs text-slate-400">
                        PM: {personName(peopleMap, project.project_manager_id)}
                      </p>
                    </div>
                    {["admin", "qc"].includes(me?.role) && (
                      <button
                        onClick={() => setAssignModal(project)}
                        className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
                        title="Assign QC Engineer"
                      >
                        <UserPlus size={16} />
                      </button>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                    {[["Folders", pDrawings.length, "text-white"], ["PDFs", pPdfs.length, "text-white"], ["Waiting", pendingCount, "text-amber-300"], ["Rework", pPdfs.filter((f) => f.latest_status === "rework_requested").length, "text-red-300"]].map(([label, n, tone]) => (
                      <div key={label} className="rounded-xl bg-[#0D172A] p-2.5">
                        <p className="text-[11px] text-slate-400">{label}</p>
                        <p className={`mt-0.5 text-lg font-bold ${tone}`}>{n}</p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-[11px] text-slate-400"><span>{pPdfs.filter((f) => f.latest_status === "approved").length} of {pPdfs.length} PDFs approved</span><span>Avg density <strong className="text-white">{avgDensity}</strong></span></div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pPdfs.length ? Math.round((pPdfs.filter((f) => f.latest_status === "approved").length / pPdfs.length) * 100) : 0}%` }} /></div>
                  </div>

                  {pAssigns.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {pAssigns.map((a) => (
                        <span key={a.id} className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 text-[11px] text-blue-300">
                          {personName(peopleMap, a.qc_user_id)} ({a.qc_role.replace("qc_", "").toUpperCase()})
                        </span>
                      ))}
                    </div>
                  )}

                </div>

                <div className="border-t border-slate-700/70 bg-[#0D172A] px-5 py-3">
                  <button onClick={() => navigate(`${base}/reviews?project=${project.id}`)} className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                    <FileText size={15} /> Open folders & review PDFs <ArrowRight size={14} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {assignModal && (
        <Modal
          title={`Assign QC Engineer — ${assignModal.name}`}
          onClose={() => setAssignModal(null)}
          footer={
            <>
              <button type="button" onClick={() => setAssignModal(null)} className={btnGhost}>Cancel</button>
              <button type="submit" form="assign-qc-form" className={btnPrimary} disabled={assignQcProject.isPending}>
                {assignQcProject.isPending ? "Saving..." : "Assign QC"}
              </button>
            </>
          }
        >
          <form id="assign-qc-form" onSubmit={handleAssign} className="space-y-4">
            <Field label="QC User">
              <select className={inputCls} required value={qcUserId} onChange={(e) => setQcUserId(e.target.value)}>
                <option value="">Select QC user...</option>
                {qcUsers.map((u) => <option key={u.id} value={u.id}>{u.full_name || "Unnamed user"} ({u.role})</option>)}
              </select>
            </Field>
            <Field label="QC Responsibility Role">
              <select className={inputCls} value={qcRole} onChange={(e) => setQcRole(e.target.value)}>
                <option value="qc_engineer">QC Engineer (Layer 3)</option>
                <option value="qc_lead">QC Lead (Layer 4)</option>
                <option value="qc_manager">QC Manager (Layer 5)</option>
              </select>
            </Field>
          </form>
        </Modal>
      )}
    </Page>
  );
}
