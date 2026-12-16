// Returns ONLY public client configuration (never secret keys or GEMINI_API_KEY)
module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const supabaseUrl = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const supabasePublishableKey = (process.env.SUPABASE_PUBLISHABLE_KEY || "").trim();
  const vapidPublicKey = (process.env.VAPID_PUBLIC_KEY || "").trim();

  return res.status(200).json({
    supabaseConfigured: Boolean(supabaseUrl && supabasePublishableKey),
    supabaseUrl: supabaseUrl || "",
    supabasePublishableKey: supabasePublishableKey || "",
    pushConfigured: Boolean(vapidPublicKey && process.env.VAPID_PRIVATE_KEY),
    vapidPublicKey: vapidPublicKey || ""
  });
};
