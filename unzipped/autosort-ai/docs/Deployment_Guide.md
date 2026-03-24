# AutoSort AI — Deployment Guide
## Target: Vercel (frontend) + Railway (backend) + Supabase (DB) + MinIO / S3

---

## 1. Prerequisites

- Node.js 20+
- A [Railway](https://railway.app) account
- A [Vercel](https://vercel.com) account
- A [Supabase](https://supabase.com) project **or** any PostgreSQL instance

---

## 2. Backend — Railway

### 2a. Create Railway project

```bash
# Install Railway CLI
npm install -g @railway/cli
railway login
railway init
```

### 2b. Add services in Railway dashboard

1. **PostgreSQL** — click "New Service → Database → PostgreSQL"
2. **Redis** — click "New Service → Database → Redis"
3. **Backend** — click "New Service → GitHub Repo" → select this repo
   - Set root directory: `server`
   - Build command: `npm run build`
   - Start command: `node dist/index.js`

### 2c. Set environment variables in Railway

In your backend service → Variables:

```
DATABASE_URL         = (auto-linked from Railway PostgreSQL)
REDIS_URL            = (auto-linked from Railway Redis)
JWT_SECRET           = (generate: openssl rand -hex 32)
ENCRYPTION_KEY       = (generate: openssl rand -hex 16)
FRONTEND_URL         = https://your-app.vercel.app
PORT                 = 3001
NODE_ENV             = production
STORAGE_ENDPOINT     = https://s3.amazonaws.com  (or MinIO URL)
STORAGE_ACCESS_KEY   = your_key
STORAGE_SECRET_KEY   = your_secret
STORAGE_BUCKET       = autosort-prod
STORAGE_REGION       = eu-west-1
```

### 2d. Run database migrations

```bash
railway run -- npx prisma migrate deploy
```

---

## 3. Frontend — Vercel

### 3a. Import project

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import this repository
3. Set **Root Directory** to `frontend`
4. Framework preset: **Vite**

### 3b. Environment variables in Vercel

```
VITE_API_URL = https://your-backend.railway.app/api
```

### 3c. Deploy

Vercel auto-deploys on every push to `main`. Manual deploy:

```bash
cd frontend
npx vercel --prod
```

---

## 4. Storage — AWS S3 or MinIO

### Option A: AWS S3

1. Create bucket `autosort-prod` in your preferred region
2. Set bucket policy to allow your backend IAM role
3. Enable CORS:

```json
[{
  "AllowedHeaders": ["*"],
  "AllowedMethods": ["GET", "PUT", "POST", "DELETE"],
  "AllowedOrigins": ["https://your-app.vercel.app"],
  "ExposeHeaders": ["ETag"]
}]
```

### Option B: Self-hosted MinIO on Railway

Add MinIO as a Railway service using image `minio/minio:latest` with:
```
MINIO_ROOT_USER     = your_access_key
MINIO_ROOT_PASSWORD = your_secret_key
```
Command: `server /data --console-address :9001`

---

## 5. Local Development

```bash
# Clone & install
git clone https://github.com/your-org/autosort-ai.git
cd autosort-ai
npm run install:all

# Start all services (Docker)
docker compose up -d postgres redis minio

# Copy env files
cp server/.env.example server/.env
cp frontend/.env.example frontend/.env.local

# Run migrations
cd server && npx prisma migrate dev --name init

# Start dev servers (two terminals)
npm run dev:server   # http://localhost:3001
npm run dev:frontend # http://localhost:5173
```

---

## 6. Run Tests

```bash
npm test                  # all unit tests
npm run test:coverage     # with coverage report
```

---

## 7. Secrets management

- All API keys stored AES-256 encrypted in the `garages.api_key_encrypted` column.
- JWT signed with `JWT_SECRET` (HS256), 7-day expiry.
- Download URLs are signed with `ENCRYPTION_KEY`, 1-hour expiry by default.
- **Never** commit `.env` files. All secrets go through Railway / Vercel env vars.

---

## 8. Data retention & GDPR

- `batches.retention_expiry` defaults to `now() + 14 days`.
- A cron job (or Railway scheduled task) should run daily:

```sql
DELETE FROM processed_images
WHERE batch_id IN (
  SELECT id FROM batches WHERE retention_expiry < now()
);
DELETE FROM batches WHERE retention_expiry < now();
```

- Deletion endpoint: `DELETE /api/jobs/:job_id` (admin only) removes DB records + storage objects.

---

## 9. Monitoring

- Railway provides built-in metrics (CPU, memory, request volume).
- Add [Sentry](https://sentry.io) for error tracking:
  ```bash
  cd server && npm install @sentry/node
  ```
- Batch metrics stored in `batches.metrics` JSONB are visible on the Analytics page.
