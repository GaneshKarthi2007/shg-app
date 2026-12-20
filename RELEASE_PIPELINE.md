# GitHub Auto-Update & APK Release Pipeline

Whenever you push a new version tag (e.g., `v1.0.2`), GitHub Actions automatically:
1. Runs unit tests, ESLint, and Vite/PWA build.
2. Builds the Android APK (`shg-app-v1.0.2.apk`) using JDK 21.
3. Publishes a **GitHub Release** with a direct public APK download link.
4. Updates `version.json` on **GitHub Pages** so installed mobile apps automatically display the **"New update available — Download Update"** banner.

---

## One-Time Setup

### 1. Create a new GitHub repository
1. Open [github.com/new](https://github.com/new).
2. Repository name: **`shg-app`** (keep **Public** so members can download release APKs and free GitHub Pages works cleanly).
3. Do **NOT** initialize with README, `.gitignore`, or license (this project already has them).
4. Click **Create repository**.

### 2. Push your local Git repo to GitHub
Run these commands in `d:\SHG APP`:
```powershell
git remote add origin https://github.com/GaneshKarthi2007/shg-app.git
git push -u origin main --tags
```

### 3. Add GitHub Secrets
In your GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**, add:
| Secret Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://lwbsfekgnruyqukmhffj.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase publishable/anon key from `.env` |
| `VITE_VERSION_CHECK_URL` | `https://ganeshkarthi2007.github.io/shg-app/version.json` |

### 4. Enable GitHub Pages
In your GitHub repo → **Settings → Pages → Build and deployment → Source**:
- Select **GitHub Actions**.

*(Note: Never commit `.env` or keystores to GitHub — they stay ignored in `.gitignore` and are injected safely via Secrets.)*

---

## Releasing a New Update (every future version)
```powershell
npm run release -- 1.0.2 "Short summary of what changed"
git add -A
git commit -m "chore: release v1.0.2"
git tag -a v1.0.2 -m "Release v1.0.2"
git push origin main --tags
```

Within ~3 minutes:
- New APK is downloadable at: `https://github.com/GaneshKarthi2007/shg-app/releases/latest`
- Installed mobile apps detect `v1.0.2` from `version.json` and show the one-tap **Update Banner**.
- Check **Settings → App Version & Updates → Check for Updates** to test anytime!

