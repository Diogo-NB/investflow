-- CreateTable
CREATE TABLE "post_migration_script_runs" (
    "script_name" TEXT NOT NULL,
    "ran_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_migration_script_runs_pkey" PRIMARY KEY ("script_name")
);
