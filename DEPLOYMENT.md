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

```powershell
npm run build --workspace=@blanket-run/shared
npm run build --workspace=blanket-run-web
Compress-Archive -Path "apps/web/dist/*" -DestinationPath "blanket-run-frontend.zip" -Force
```

---

## 3. Manual AWS Amplify Hosting Deployment

1. Open **AWS Amplify Console** (`ap-south-1`) → **Create new app** → **Deploy without Git provider** → **Next**.
2. Enter app name (`blanket-run-web`) and environment (`prod`).
3. Choose **Drag and drop** and upload `blanket-run-frontend.zip` → **Save and deploy**.
4. In **Hosting → Rewrites and redirects**, add an SPA rewrite rule:
   - **Source address:** `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>`
   - **Target address:** `/index.html`
   - **Type:** `200 (Rewrite)`
5. Copy the generated Amplify URL (`https://...amplifyapp.com`) and re-run the CDK deploy command in Section 1 with `FRONTEND_ORIGIN` set so API Gateway CORS allows the Amplify origin.
