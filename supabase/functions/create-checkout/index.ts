import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return Response.json({ error: "Sign in first." }, { status: 401, headers: cors });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: auth } } },
    );
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return Response.json({ error: "Invalid session." }, { status: 401, headers: cors });

    const body = await req.json();
    const plans: Record<string, { amount: number; currency: string; name: string }> = {
      plus: { amount: 19000, currency: "UGX", name: "Spinwise Plus" },
      creator: { amount: 35000, currency: "UGX", name: "Spinwise Creator" },
    };
    const plan = plans[body.plan];
    if (!plan) return Response.json({ error: "Unknown plan." }, { status: 400, headers: cors });

    const secret = Deno.env.get("FLW_SECRET_KEY");
    if (!secret) throw new Error("Payment provider is not configured.");
    const txRef = `sw_${user.id}_${crypto.randomUUID()}`;
    const { error: insertError } = await supabase.from("payments").insert({
      user_id: user.id, provider_tx_ref: txRef, amount: plan.amount, plan: body.plan,
      currency: plan.currency, purpose: "subscription",
    });
    if (insertError) throw insertError;

    const response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: txRef, amount: plan.amount, currency: plan.currency,
        redirect_url: Deno.env.get("PAYMENT_REDIRECT_URL"),
        customer: { email: user.email },
        customizations: { title: "Spinwise", description: plan.name },
        meta: { user_id: user.id, plan: body.plan },
      }),
    });
    const result = await response.json();
    if (!response.ok || result.status !== "success" || !result.data?.link) {
      throw new Error(result.message ?? "Could not start payment.");
    }
    return Response.json({ checkout_url: result.data.link, tx_ref: txRef }, { headers: cors });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unexpected error." }, { status: 500, headers: cors });
  }
});
