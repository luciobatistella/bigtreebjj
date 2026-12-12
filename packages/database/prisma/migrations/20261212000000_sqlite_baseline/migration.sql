-- CreateTable
CREATE TABLE "Person" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fullName" TEXT NOT NULL,
    "nicknames" TEXT NOT NULL DEFAULT '[]',
    "country" TEXT,
    "city" TEXT,
    "team" TEXT,
    "bio" TEXT,
    "profileUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PersonAlias" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "personId" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PersonAlias_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "foundedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Academy" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "organizationId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PersonAffiliation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "personId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "affiliationType" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PersonAffiliation_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PersonAffiliation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LineageClaim" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentPersonId" TEXT NOT NULL,
    "teacherPersonId" TEXT,
    "claimType" TEXT NOT NULL,
    "relationshipLabel" TEXT NOT NULL,
    "dateStart" DATETIME,
    "dateEnd" DATETIME,
    "location" TEXT,
    "status" TEXT NOT NULL,
    "evidenceLevel" TEXT NOT NULL,
    "confidenceScore" REAL NOT NULL,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "promotionGroupId" TEXT,
    CONSTRAINT "LineageClaim_studentPersonId_fkey" FOREIGN KEY ("studentPersonId") REFERENCES "Person" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LineageClaim_teacherPersonId_fkey" FOREIGN KEY ("teacherPersonId") REFERENCES "Person" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LineageClaim_promotionGroupId_fkey" FOREIGN KEY ("promotionGroupId") REFERENCES "PromotionGroup" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ClaimEvidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lineageClaimId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "captureDate" DATETIME,
    "author" TEXT,
    "curatorNotes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClaimEvidence_lineageClaimId_fkey" FOREIGN KEY ("lineageClaimId") REFERENCES "LineageClaim" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Source" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "captureDate" DATETIME,
    "author" TEXT,
    "curatorNotes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ExternalSourceProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "source_name" TEXT NOT NULL,
    "source_profile_url" TEXT NOT NULL,
    "external_name" TEXT NOT NULL,
    "nickname" TEXT,
    "listed_team_text" TEXT,
    "captured_at" DATETIME NOT NULL,
    "source_status" TEXT NOT NULL,
    "raw_hash" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ExternalProfileSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "external_profile_id" TEXT NOT NULL,
    "source_profile_url" TEXT NOT NULL,
    "captured_at" DATETIME NOT NULL,
    "raw_hash" TEXT NOT NULL,
    "parsed_payload" TEXT NOT NULL,
    "source_status" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExternalProfileSnapshot_external_profile_id_fkey" FOREIGN KEY ("external_profile_id") REFERENCES "ExternalSourceProfile" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExternalFactCandidate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "external_profile_id" TEXT NOT NULL,
    "candidate_type" TEXT NOT NULL,
    "subject_name" TEXT NOT NULL,
    "object_name" TEXT,
    "structured_value" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,
    "source_locator" TEXT NOT NULL,
    "evidence_level" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "confidence_score" REAL NOT NULL,
    "imported_at" DATETIME NOT NULL,
    CONSTRAINT "ExternalFactCandidate_external_profile_id_fkey" FOREIGN KEY ("external_profile_id") REFERENCES "ExternalSourceProfile" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CrawlRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "connector_name" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "dry_run" BOOLEAN NOT NULL DEFAULT false,
    "catalog_discovered" INTEGER NOT NULL DEFAULT 0,
    "profiles_queued" INTEGER NOT NULL DEFAULT 0,
    "profiles_fetched" INTEGER NOT NULL DEFAULT 0,
    "profiles_skipped" INTEGER NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" DATETIME
);

-- CreateTable
CREATE TABLE "CrawlLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "crawl_run_id" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "source_url" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CrawlLog_crawl_run_id_fkey" FOREIGN KEY ("crawl_run_id") REFERENCES "CrawlRun" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OfficialObservation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "BlackBeltRegistry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "personId" TEXT NOT NULL,
    "awardedBy" TEXT,
    "awardedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "CompetitionRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "personId" TEXT NOT NULL,
    "eventName" TEXT NOT NULL,
    "result" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ReviewQueue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "LineageSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "protocol" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "instagram" TEXT,
    "teacherPersonId" TEXT,
    "teacherName" TEXT NOT NULL,
    "teacherPersonIds" TEXT NOT NULL DEFAULT '[]',
    "teacherNames" TEXT NOT NULL DEFAULT '[]',
    "academyTeam" TEXT,
    "city" TEXT,
    "country" TEXT,
    "countryCode" TEXT,
    "promotionDate" DATETIME,
    "claimType" TEXT NOT NULL DEFAULT 'black_belt_awarded_by',
    "graduationTrack" TEXT,
    "certificateCompletenessConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "evidenceUrls" TEXT NOT NULL DEFAULT '[]',
    "evidenceNotes" TEXT,
    "certificateOriginalName" TEXT,
    "certificateMimeType" TEXT,
    "certificateSize" INTEGER,
    "certificateStoragePath" TEXT,
    "certificateSha256" TEXT,
    "consent" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_review',
    "personId" TEXT,
    "lineageClaimId" TEXT,
    "reviewerNotes" TEXT,
    "reviewedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "LineageSubmissionCertificate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "submissionId" TEXT NOT NULL,
    "track" TEXT NOT NULL,
    "beltRank" TEXT NOT NULL,
    "beltLabel" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "awardedAt" DATETIME,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storagePath" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LineageSubmissionCertificate_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "LineageSubmission" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChangeHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "changedBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "details" TEXT,
    "personId" TEXT,
    CONSTRAINT "ChangeHistory_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ImportJob" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fileName" TEXT NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "importType" TEXT NOT NULL,
    "importCategory" TEXT,
    "status" TEXT NOT NULL DEFAULT 'uploaded',
    "storagePath" TEXT,
    "fileSize" INTEGER,
    "uploadedBy" TEXT,
    "summary" TEXT,
    "result" TEXT,
    "metadata" TEXT,
    "mapping" TEXT,
    "validationSummary" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ImportRow" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "importJobId" TEXT NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "originalRowNumber" INTEGER NOT NULL,
    "rawPayload" TEXT NOT NULL,
    "validationResult" TEXT NOT NULL,
    "entityType" TEXT,
    "createdEntityId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "importedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "personId" TEXT,
    CONSTRAINT "ImportRow_importJobId_fkey" FOREIGN KEY ("importJobId") REFERENCES "ImportJob" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ImportRow_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DuplicateCandidate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entityType" TEXT NOT NULL,
    "entityName" TEXT NOT NULL,
    "confidence" REAL NOT NULL,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ReviewDecision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lineageClaimId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "notes" TEXT,
    "reviewerId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReviewDecision_lineageClaimId_fkey" FOREIGN KEY ("lineageClaimId") REFERENCES "LineageClaim" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PromotionGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "ExternalSourceProfile_source_profile_url_key" ON "ExternalSourceProfile"("source_profile_url");

-- CreateIndex
CREATE UNIQUE INDEX "LineageSubmission_protocol_key" ON "LineageSubmission"("protocol");

-- CreateIndex
CREATE INDEX "LineageSubmission_status_createdAt_idx" ON "LineageSubmission"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LineageSubmissionCertificate_submissionId_sequence_idx" ON "LineageSubmissionCertificate"("submissionId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

