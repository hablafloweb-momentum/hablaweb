const webpush = require("web-push");

function getSupabaseCreds() {
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "").trim();
  return { url, key };
}

function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = (process.env.VAPID_SUBJECT || "mailto:admin@hablaflow.app").trim();
  return { publicKey, privateKey, subject };
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") return res.status(204).end();

  const { url: sbUrl, key: sbKey } = getSupabaseCreds();
  const vapid = getVapidConfig();
  const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ha9780fl2354web";

  if (!sbUrl || !sbKey) {
    return res.status(500).json({ error: "Supabase environment variables are not configured." });
  }

  const sbHeaders = {
    apikey: sbKey,
    Authorization: `Bearer ${sbKey}`,
    "Content-Type": "application/json"
  };

  if (req.method === "GET") {
    let subscriberCount = 0;
    try {
      const r = await fetch(`${sbUrl}/rest/v1/push_subscriptions?select=endpoint`, {
        headers: { ...sbHeaders, Prefer: "count=exact" }
      });
      if (r.ok) {
        const rows = await r.json();
        if (Array.isArray(rows)) subscriberCount = rows.length;
      }
    } catch (e) {}
    return res.status(200).json({
      configured: Boolean(vapid.publicKey && vapid.privateKey),
      vapidPublicKey: vapid.publicKey || "",
      subscriberCount
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const action = body.action || "";

  if (action === "subscribe") {
    const sub = body.subscription;
    if (!sub || !sub.endpoint) {
      return res.status(400).json({ error: "Invalid push subscription." });
    }
    const row = {
      endpoint: sub.endpoint,
      subscription: sub,
      username: String(body.username || "").slice(0, 60),
      role: body.role === "admin" ? "admin" : "student",
      updated_at: new Date().toISOString()
    };
    const r = await fetch(`${sbUrl}/rest/v1/push_subscriptions`, {
      method: "POST",
      headers: {
        ...sbHeaders,
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify(row)
    });
    if (!r.ok) {
      const txt = await r.text();
      return res.status(500).json({ error: `Supabase error (${r.status}): ${txt}` });
    }
    return res.status(200).json({ ok: true });
  }

  if (action === "unsubscribe") {
    const endpoint = String(body.endpoint || "");
    if (!endpoint) return res.status(400).json({ error: "Missing endpoint." });
    const r = await fetch(
      `${sbUrl}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`,
      { method: "DELETE", headers: sbHeaders }
    );
    if (!r.ok) {
      const txt = await r.text();
      return res.status(500).json({ error: `Supabase error (${r.status}): ${txt}` });
    }
    return res.status(200).json({ ok: true });
  }

  if (action === "send") {
    if (body.adminPassword !== ADMIN_PASSWORD) {
      return res.status(403).json({ error: "Admin authorization required." });
    }
    if (!vapid.publicKey || !vapid.privateKey) {
      return res.status(500).json({ error: "VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY is missing in Vercel." });
    }

    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

    const listRes = await fetch(`${sbUrl}/rest/v1/push_subscriptions?select=endpoint,subscription`, {
      headers: sbHeaders
    });
    if (!listRes.ok) {
      const txt = await listRes.text();
      return res.status(500).json({ error: `Failed to fetch subscriptions: ${txt}` });
    }
    const rows = await listRes.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(200).json({ ok: true, sent: 0, failed: 0, total: 0 });
    }

    const pushPayload = JSON.stringify({
      title: String(body.title || "HablaFlow").slice(0, 120),
      body: String(body.message || "New study material has been uploaded!").slice(0, 300),
      url: String(body.url || "/"),
      tag: "hablaflow-" + Date.now()
    });

    let sent = 0;
    let failed = 0;
    const expiredEndpoints = [];

    await Promise.all(
      rows.map(async row => {
        try {
          await webpush.sendNotification(row.subscription, pushPayload);
          sent += 1;
        } catch (err) {
          failed += 1;
          if (err && (err.statusCode === 404 || err.statusCode === 410)) {
            expiredEndpoints.push(row.endpoint);
          }
        }
      })
    );

    if (expiredEndpoints.length > 0) {
      await Promise.all(
        expiredEndpoints.map(ep =>
          fetch(`${sbUrl}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(ep)}`, {
            method: "DELETE",
            headers: sbHeaders
          }).catch(() => {})
        )
      );
    }

    return res.status(200).json({ ok: true, sent, failed, total: rows.length });
  }

  return res.status(400).json({ error: "Unknown action." });
};
