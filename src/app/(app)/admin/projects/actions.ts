"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";

export interface ProjectPatch {
  code?: string | null;
  name?: string;
  location?: string | null;
  status?: "active" | "archived";
}

export async function createProject(input: {
  code?: string | null;
  name: string;
  location?: string | null;
  status?: "active" | "archived";
}) {
  await requireRole("editor", "/admin/projects");
  const name = input.name.trim();
  if (!name) throw new Error("프로젝트명은 필수입니다");
  const sb = await createClient();
  const { error } = await sb.from("projects").insert({
    code: input.code?.trim() || null,
    name,
    location: input.location?.trim() || null,
    status: input.status ?? "active",
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/projects");
}

export async function updateProject(id: string, patch: ProjectPatch) {
  await requireRole("editor", "/admin/projects");
  const sb = await createClient();
  const clean: ProjectPatch = {};
  if (patch.code !== undefined) clean.code = patch.code?.trim() || null;
  if (patch.name !== undefined) {
    const t = patch.name.trim();
    if (!t) throw new Error("프로젝트명은 필수입니다");
    clean.name = t;
  }
  if (patch.location !== undefined) clean.location = patch.location?.trim() || null;
  if (patch.status !== undefined) clean.status = patch.status;
  const { error } = await sb.from("projects").update(clean).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/projects");
}

export async function deleteProject(id: string) {
  await requireRole("editor", "/admin/projects");
  const sb = await createClient();
  const { error } = await sb.from("projects").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/projects");
}
