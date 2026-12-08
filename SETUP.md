# Setup

One-time, about 20 minutes, all in a browser. Parts 1–3 need you; after that, Claude carries on.

## 1. Supabase (10 minutes, on the Mac)

1. Go to supabase.com → Start your project → Continue with GitHub.
2. Create a project. Name: `growth-hub`. Database password: Generate, and save it in your password manager (you won't type it day to day). Region: **South Asia (Mumbai)**. Wait about 2 minutes while it's set up.
3. Authentication → Users → Add user → Create new user: your email and a strong password, and tick **Auto Confirm User**.
4. Authentication → Sign In / Providers: turn **off** "Allow new users to sign up", then save.
5. Copy two values:
   - **Project URL:** on the project's home page, or Project Settings → Data API.
   - **Publishable key:** Project Settings → API Keys (it starts with `sb_publishable_`). If you only see legacy keys, copy the **anon public** one.
   - Never copy or share the **secret** or **service_role** key, or the database password.
6. Optional, and saves a step: connect **Supabase** in Claude (Settings → Connectors), so Claude can set up the database for you.

## 2. GitHub (3 minutes)

1. github.com/new → name it `growth-hub` → **Public** → don't add a README → Create repository.
2. In the new repository: Settings → Pages → Build and deployment → Source: **GitHub Actions**.
3. If Claude can't see the repository later: github.com → Settings → Applications → Claude → Configure, and add `growth-hub`.

## 3. Send Claude three things

The repository name (`your-username/growth-hub`), the Project URL, and the Publishable key. All three are safe to share.

Claude then pushes this kit, sets up the database (or gives you one SQL file to paste into Supabase → SQL Editor → Run), and checks it.

## 4. Start the build (2 minutes)

Open Claude Code (claude.ai/code, where you built EvalGate), choose the `growth-hub` repository, and send:

> Build Phase 1 of Growth Hub exactly as SPEC.md says, following CLAUDE.md. I'm only reachable by phone, so don't stop to ask me anything: decide, record it in DECISIONS.md, and keep going until M1 is live on GitHub Pages, then finish M2 to M4.

## 5. On the iPhone, once M1 is live

1. Open `https://your-username.github.io/growth-hub/` in Safari.
2. Share → Add to Home Screen. Leave "Open as Web App" on, then Add.
3. Open it from the Home Screen icon, sign in once, and log today.

## 6. Day to day

- Log from the icon. No signal is fine: edits wait and sync when you're back online.
- Something broken? Screenshot it and tell the Claude Code session from the Claude app on your phone. The fix deploys in a few minutes; check Settings for the new version.

## If something goes wrong

| You see | Do this |
|---|---|
| "Not configured yet" | The config values are missing; tell Claude. |
| Sign-in fails | Check the email and password. In Supabase, your user must show as confirmed. |
| The old version after a fix | Close the app fully and reopen it, then check the version in Settings. |
| An email from Supabase about pausing | Open the app or the Supabase dashboard once. Free projects pause after about a week without use. |
