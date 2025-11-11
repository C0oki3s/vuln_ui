import { listProjects, type Project } from "../../lib/api";
import { ProjectsTable } from "../../components/projects/projects-table";

export default async function ProjectsPage() {
  let projects: Project[] = [];
  try {
    projects = await listProjects();
  } catch (error) {
    projects = [];
  }
  return <ProjectsTable initialProjects={projects ?? []} />;
}
