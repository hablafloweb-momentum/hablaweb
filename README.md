# HablaFlow — Spanish Learning Platform (Vercel + Gemini AI + Google Drive + Supabase)

## 1. Deploy to Vercel
1. Unzip all files and upload them (including `api/ai.js`, `api/config.js`, `index.html`, `vercel.json`) to your GitHub repository.
2. Import the repository in Vercel.

## 2. Enable Google Gemini AI (Server-Side Secure)
1. Get a free API key from [Google AI Studio](https://aistudio.google.com/).
2. In **Vercel → Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` = your `AIza...` key
   - *(Optional)* `GEMINI_PRIMARY_MODEL` = `gemini-3.8-flash`
   - *(Optional)* `GEMINI_LITE_MODEL` = `gemini-3.5-flash-lite`
3. Go to **Deployments → Redeploy** so the key activates for all users.

## 3. Connect Supabase (Optional — Replaces Firebase Automatically)
1. Open your Supabase project → **SQL Editor** → paste and run `supabase/schema.sql`.
2. In **Vercel → Environment Variables**, add:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_PUBLISHABLE_KEY` = your Supabase anon/publishable key
3. **Redeploy** on Vercel — HablaFlow will automatically switch to Supabase sync!

## 4. Google Drive Sharing Permissions
For every PDF, Audio, Video, or Folder linked from Google Drive, set **General access → Anyone with the link (Viewer)** so students can open or preview it inside HablaFlow.
