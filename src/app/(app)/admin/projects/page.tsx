import { getAllBoqItems, getProjects } from "@/lib/db";
import { ProjectsAdmin } from "./ProjectsAdmin";

export const dynamic = "force-dynamic";

export default async function AdminProjectsPage() {
  const [projects, boqs] = await Promise.all([getProjects(), getAllBoqItems()]);
  const usage = new Map<string, number>();
  for (const b of boqs) usage.set(b.project_id, (usage.get(b.project_id) ?? 0) + 1);
  const rows = projects.map((p) => ({ ...p, boqCount: usage.get(p.id) ?? 0 }));
  return <ProjectsAdmin rows={rows} />;
}
