-- CreateTable
CREATE TABLE "RegistryAthlete" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "source" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "academy" TEXT,
    "belt" TEXT NOT NULL,
    "rankingCategory" TEXT,
    "gender" TEXT,
    "ruleset" TEXT,
    "points" REAL,
    "personId" TEXT,
    "matchStatus" TEXT NOT NULL DEFAULT 'unmatched',
    "matchScore" REAL,
    "matchNote" TEXT,
    "networkPersonId" TEXT,
    "importedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "RegistryAthlete_sourceUrl_key" ON "RegistryAthlete"("sourceUrl");

-- CreateIndex
CREATE INDEX "RegistryAthlete_personId_idx" ON "RegistryAthlete"("personId");

-- CreateIndex
CREATE INDEX "RegistryAthlete_matchStatus_idx" ON "RegistryAthlete"("matchStatus");

-- CreateIndex
CREATE INDEX "RegistryAthlete_networkPersonId_idx" ON "RegistryAthlete"("networkPersonId");

