# Blanket Run MVP — Deployment Guide

## 1. Backend Deployment Command (Required for MVP API Routes & Auto-Provisioning)

Because the MVP adds DynamoDB-backed handlers for `/api/v1/inventory-lots/{lotId}`, `/api/v1/shelter-needs`, `/api/v1/claims/mine`, `/api/v1/claims/{claimId}`, `/api/v1/claims/{claimId}/cancel`, and Cognito `sub` auto-provisioning on `GET /api/v1/me` (plus `grantReadWriteData` on `UsersTable` in `infra/lib/blanket-run-stack.ts`), deploy the backend stack from `infra/`:

```powershell
cd infra
$env:FRONTEND_ORIGIN="https://<your-amplify-domain>.amplifyapp.com"   # Optional on first deploy; set after Amplify generates URL
npx cdk deploy BlanketRun-dev-Stack
```

> If you don't know your Amplify URL yet, deploy once without `FRONTEND_ORIGIN` so the new Lambda handlers are live, then redeploy with `$env:FRONTEND_ORIGIN="https://<your-amplify-domain>.amplifyapp.com"` after Amplify Hosting gives you the URL.

### Optional: Seed Demo Inventory & Needs

```powershell
npx tsx scripts/seed.ts --dry-run
npx tsx scripts/seed.ts --volunteer-sub <COGNITO_USER_SUB>
```

*(Note: Any user who signs up via Cognito will also be auto-provisioned as `VOLUNTEER` on their first `GET /api/v1/me` call once the updated Lambda is deployed.)*

---

## 2. Frontend Build & Deployment ZIP

### Environment Variables (`apps/web/.env.local`, UTF-8 without BOM)

```dotenv
VITE_API_URL=https://pp1boqcw4a.execute-api.ap-south-1.amazonaws.com
VITE_AWS_REGION=ap-south-1
VITE_USER_POOL_ID=ap-south-1_jTY2oTEKV
VITE_USER_POOL_CLIENT_ID=6hg95h36dbs94tavilb76uea
```

### Build & Create ZIP (Windows PowerShell, from repo root)

> **Important:** Do **not** use PowerShell 5's `Compress-Archive`, because it writes Windows backslashes (`assets\...`) inside the ZIP, causing Linux/Amplify Hosting to return `404` for `/assets/*` files. Use `.NET ZipFile` with forward slashes (`/`) instead:

```powershell
npm run build --workspace=@blanket-run/shared
npm run build --workspace=blanket-run-web
Remove-Item blanket-run-frontend.zip -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open("$PWD\blanket-run-frontend.zip", 'Create')
$dist = (Resolve-Path "apps/web/dist").Path
Get-ChildItem -Path $dist -Recurse -File | ForEach-Object {
  $entry = $_.FullName.Substring($dist.Length + 1).Replace('\', '/')
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $entry) | Out-Null
}
$zip.Dispose()
```

---

## 3. Manual AWS Amplify Hosting (Gen 3) Deployment

1. SPA rewrites for Amplify Gen 3 are already configured in `apps/web/public/amplify.jsonc` (copied into `apps/web/dist/amplify.jsonc` and included at the root of `blanket-run-frontend.zip`) for all client-side routes (`/signin`, `/home`, `/inventory`, `/lots/:lotId`, `/needs`, `/needs/:needId`, `/claim`, `/claims`, `/claims/:claimId`).
2. Open **AWS Amplify Console** (`ap-south-1`) → **Create new app** → **Deploy without Git provider** → **Next** (or upload a new deployment to your existing app's `production` environment).
3. Drag and drop `blanket-run-frontend.zip` → **Save and deploy**.
4. Copy the generated Amplify URL (`https://...amplify.app`) and re-run the CDK deploy command in Section 1 with `FRONTEND_ORIGIN` set so API Gateway CORS allows the Amplify origin.
