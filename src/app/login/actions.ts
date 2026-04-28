"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";

/**
 * Demo bypass: signs in the whitelisted email without an OTP round-trip.
 *
 * This action ONLY runs when ALL of these env vars are configured server-side:
 *   - SUPABASE_SERVICE_ROLE_KEY     (server-only — never exposed to the client)
 *   - ADMIN_BYPASS_EMAIL            (single allow-listed address)
 *   - NEXT_PUBLIC_DEMO_BYPASS=true  (controls button visibility on /login)
 *
 * Strategy:
 *   1. Use service_role to generate a one-shot magiclink token for the email.
 *   2. Verify that token through the SSR client so the auth cookies are set.
 *   3. Redirect to /admin.
 *
 * Remove the env vars (or NEXT_PUBLIC_DEMO_BYPASS) when launch is done — both
 * the button and the action become inert.
 */
export async function demoAdminLogin() {
  const email = process.env.ADMIN_BYPASS_EMAIL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!email || !serviceKey || !supabaseUrl || !anonKey) {
    throw new Error(
      "데모 진입이 비활성화 상태입니다. 관리자에게 환경 변수 설정을 요청하세요.",
    );
  }

  // service_role admin client — used only inside this server action.
  const admin = createAdminClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Ensure the user exists & is confirmed (no-op if already exists).
  // (Optional safety net — handle_new_user trigger creates the profile.)
  await admin.auth.admin
    .createUser({ email, email_confirm: true })
    .catch(() => undefined);

  // Promote the bypass account to admin so /admin works immediately,
  // bypassing the manual `update profiles set role='admin'` step.
  await admin
    .from("profiles")
    .update({ role: "admin" })
    .eq("email", email)
    .then(() => undefined, () => undefined);

  // Generate a magiclink hashed_token for the whitelisted email.
  const { data, error: linkErr } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (linkErr) throw new Error(`generateLink: ${linkErr.message}`);

  const tokenHash = data?.properties?.hashed_token;
  if (!tokenHash) throw new Error("token_hash 가 응답에 없습니다.");

  // Verify the token through the SSR client so auth cookies are set in the response.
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
          // Server Component cannot set cookies — proxy refreshes the session.
        }
      },
    },
  });

  const { error: verifyErr } = await ssr.auth.verifyOtp({
    type: "email",
    token_hash: tokenHash,
  });
  if (verifyErr) throw new Error(`verifyOtp: ${verifyErr.message}`);

  redirect("/admin");
}
