-- CreateTable
CREATE TABLE "garages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "ai_provider" TEXT,
    "api_key_encrypted" TEXT,
    "enhancement_default" TEXT NOT NULL DEFAULT 'Selective',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "templates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "garage_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slots" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "templates_garage_id_fkey" FOREIGN KEY ("garage_id") REFERENCES "garages" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "batches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "garage_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "prefix_name" TEXT,
    "image_count" INTEGER,
    "enhancement_mode" TEXT NOT NULL DEFAULT 'Selective',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retention_expiry" DATETIME NOT NULL,
    "metrics" TEXT,
    CONSTRAINT "batches_garage_id_fkey" FOREIGN KEY ("garage_id") REFERENCES "garages" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "batches_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "processed_images" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batch_id" TEXT NOT NULL,
    "original_filename" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "thumb_path" TEXT,
    "sub_category" TEXT,
    "assigned_slot" INTEGER,
    "confidence_score" REAL,
    "is_enhanced" BOOLEAN NOT NULL DEFAULT false,
    "enhanced_storage_path" TEXT,
    "quality_score" REAL,
    "phash" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_feedback" TEXT,
    CONSTRAINT "processed_images_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "assignments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batch_id" TEXT NOT NULL,
    "slot_id" TEXT NOT NULL,
    "photo_id" TEXT NOT NULL,
    "assigned_by" TEXT NOT NULL,
    "confidence_pct" REAL NOT NULL,
    "is_enhanced_used" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "assignments_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "assignments_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "processed_images" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "feedback_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batch_id" TEXT NOT NULL,
    "photo_id" TEXT NOT NULL,
    "original_score" REAL NOT NULL,
    "corrected_slot" INTEGER NOT NULL,
    "user_reason" TEXT,
    "user_id" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "feedback_logs_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "feedback_logs_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "processed_images" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "embeddings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "photo_id" TEXT NOT NULL,
    "model_name" TEXT NOT NULL,
    "vector" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "embeddings_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "processed_images" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "garages_email_key" ON "garages"("email");
