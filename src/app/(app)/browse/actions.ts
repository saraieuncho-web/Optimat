"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";

/**
 * Quick-add a new candidate material from /browse.
 *
 * Saves with status='draft' so it lives outside the public catalog until
 * an editor explicitly promotes it. Editors-only (RLS enforces server-side too).
 */
export async function createCandidate(
  category_code: string,
): Promise<{ ok: true; id: string } | { error: string }> {
  try {
    await requireRole("editor", "/browse");
    const sb = await createClient();

    // Find the next serial within this category.
    const { data: last, error: serialErr } = await sb
      .from("materials")
      .select("serial")
      .eq("category_code", category_code)
      .order("serial", { ascending: false })
      .limit(1);
    if (serialErr) return { error: `serial lookup: ${serialErr.message}` };

    const lastSerial = last?.[0]?.serial ?? "000";
    const next = (parseInt(lastSerial, 10) + 1).toString().padStart(3, "0");

    const { data, error } = await sb
      .from("materials")
      .insert({
        category_code,
        serial: next,
        description: "",
        version: "V1",
        properties: {},
        status: "draft",
      })
      .select("id")
      .single();
    if (error) return { error: error.message };

    revalidatePath("/browse");
    revalidatePath("/admin/materials");
    return { ok: true, id: data.id as string };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "unknown error" };
  }
}
