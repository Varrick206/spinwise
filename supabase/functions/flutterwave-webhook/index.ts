import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secretHash = Deno.env.get("FLW_SECRET_HASH");
  const signature = req.headers.get("verif-hash");
  if (!secretHash || !signature || signature !== secretHash) return new Response("Unauthorized", { status: 401 });

  try {
    const event = await req.json();
    if (event?.event !== "charge.completed" || event?.data?.status !== "successful") {
      return new Response("Ignored", { status: 200 });
    }
    const txRef = event.data.tx_ref;
    const secret = Deno.env.get("FLW_SECRET_KEY");
    const verify = await fetch(`https://api.flutterwave.com/v3/transactions/${event.data.id}/verify`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    const verified = await verify.json();
    if (!verify.ok || verified?.data?.status !== "successful" || verified.data.tx_ref !== txRef) {
      return new Response("Payment verification failed", { status: 400 });
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: payment, error } = await admin.from("payments").select("*").eq("provider_tx_ref", txRef).single();
    if (error || !payment) return new Response("Unknown transaction", { status: 404 });
    if (payment.status === "successful") return new Response("Already processed", { status: 200 });
    if (Number(verified.data.amount) * 100 < payment.amount_minor || verified.data.currency !== payment.currency) {
      return new Response("Amount or currency mismatch", { status: 400 });
    }

    const { error: updateError } = await admin.from("payments").update({
      status: "successful", confirmed_at: new Date().toISOString(),
    }).eq("id", payment.id);
    if (updateError) throw updateError;

    const plan = event.data.meta?.plan;
    if (payment.purpose === "subscription" && ["plus", "creator"].includes(plan)) {
      const { error: profileError } = await admin.from("profiles").update({ plan }).eq("id", payment.user_id);
      if (profileError) throw profileError;
    }
    return new Response("OK", { status: 200 });
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "Webhook error", { status: 500 });
  }
});
