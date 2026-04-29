"use server";

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export type DemoResult = { ok: true } | { error: string };

/**
 * Demo bypass: signs in the whitelisted email without an OTP round-trip.
 *
 * Active only when ALL of the following env vars are configured server-side:
 *   - SUPABASE_SERVICE_ROLE_KEY     (server-only)
 *   - ADMIN_BYPASS_EMAIL            (single allow-listed address)
 *   - NEXT_PUBLIC_DEMO_BYPASS=true  (controls /login button visibility)
 *
 * Strategy:
 *   1. Use service_role to (idempotently) ensure the user exists & is admin.
 *   2. Generate a magiclink hashed_token for that email.
 *   3. Verify the token through the SSR client → auth cookies set.
 *
 * Returns a plain object so the caller can show errors inline.
 */
export async function demoAdminLogin(): Promise<DemoResult> {
  try {
    const email = process.env.ADMIN_BYPASS_EMAIL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!email || !serviceKey || !supabaseUrl || !anonKey) {
      const missing = [
        !email && "ADMIN_BYPASS_EMAIL",
        !serviceKey && "SUPABASE_SERVICE_ROLE_KEY",
        !supabaseUrl && "NEXT_PUBLIC_SUPABASE_URL",
        !anonKey && "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      ]
        .filter(Boolean)
        .join(", ");
      return {
        error: `데모 진입이 비활성화 상태입니다. (missing env: ${missing})`,
      };
    }

    const admin = createAdminClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Idempotent createUser — ignore "already exists" failures.
    const createRes = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (createRes.error && !/already/i.test(createRes.error.message)) {
      console.error("[demoAdminLogin] createUser:", createRes.error);
    }

    // Promote the bypass account to admin.
    const promoteRes = await admin
      .from("profiles")
      .update({ role: "admin" })
      .eq("email", email);
    if (promoteRes.error) {
      console.error("[demoAdminLogin] promote:", promoteRes.error);
    }

    const linkRes = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (linkRes.error) {
      console.error("[demoAdminLogin] generateLink:", linkRes.error);
      return { error: `generateLink: ${linkRes.error.message}` };
    }
    const tokenHash = linkRes.data?.properties?.hashed_token;
    if (!tokenHash) return { error: "token_hash 가 응답에 없습니다." };

    const cookieStore = await cookies();
    const ssr = createServerClient(supabaseUrl, anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Server Component cannot set cookies — proxy refreshes it.
          }
        },
      },
    });

    const verifyRes = await ssr.auth.verifyOtp({
      type: "email",
      token_hash: tokenHash,
    });
    if (verifyRes.error) {
      console.error("[demoAdminLogin] verifyOtp:", verifyRes.error);
      return { error: `verifyOtp: ${verifyRes.error.message}` };
    }

    return { ok: true };
  } catch (e) {
    console.error("[demoAdminLogin] unexpected:", e);
    return { error: e instanceof Error ? e.message : "unknown error" };
  }
}
