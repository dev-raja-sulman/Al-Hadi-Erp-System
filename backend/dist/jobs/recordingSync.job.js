"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startRecordingSyncJob = void 0;
const node_cron_1 = __importDefault(require("node-cron"));
const prismaClient_1 = __importDefault(require("../prismaClient"));
const googleDrive_service_1 = require("../services/googleDrive.service");
/**
 * Recording Sync Job
 *
 * Runs every 15 minutes and discovers new Google Meet recordings that
 * Google Workspace has auto-saved to Google Drive.
 *
 * Flow:
 *   1. Query the DB for the most recent recording timestamp we've stored
 *      (high-water mark) so we only fetch truly new Drive files.
 *   2. Call the Google Drive API for MP4 files created after that mark.
 *   3. For each file, attempt to match it to a ClassSession via:
 *        a. Meet code extracted from the filename → googleMeetLink match
 *        b. Time-window overlap (class schedule ± buffer)
 *   4. Upsert matched recordings into the `recordings` table (idempotent
 *      on driveFileId so re-runs are safe).
 *   5. Log unmatched files for manual review.
 *
 * Why 15 minutes?
 *   Google Meet recordings can take 10–30 min to appear in Drive after
 *   the call ends. A 15-min poll balances freshness vs. API quota.
 */
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 2000;
const fetchWithRetry = async (since, retries = 0) => {
    try {
        return await (0, googleDrive_service_1.findNewRecordings)(since);
    }
    catch (error) {
        if (retries >= MAX_RETRIES) {
            throw error;
        }
        const waitTime = BASE_DELAY_MS * Math.pow(2, retries);
        console.warn(`[RecordingSync] Google Drive API failed. Retrying in ${waitTime}ms... (Attempt ${retries + 1}/${MAX_RETRIES})`);
        await delay(waitTime);
        return fetchWithRetry(since, retries + 1);
    }
};
const startRecordingSyncJob = () => {
    // Every 15 minutes
    node_cron_1.default.schedule('*/15 * * * *', async () => {
        console.log('[RecordingSync] Starting recording sync job...');
        try {
            // ── 1. Determine the high-water mark ─────────────────────────────
            const latestRecording = await prismaClient_1.default.recording.findFirst({
                orderBy: { recordedAt: 'desc' },
                select: { recordedAt: true },
            });
            const defaultLookback = new Date(Date.now() - 24 * 60 * 60 * 1000);
            const since = latestRecording?.recordedAt ?? defaultLookback;
            console.log(`[RecordingSync] Searching Drive for recordings created after ${since.toISOString()}`);
            // ── 2. Query Google Drive for new video files with retry ──────────
            const driveFiles = await fetchWithRetry(since);
            if (driveFiles.length === 0) {
                console.log('[RecordingSync] No new recordings found in Drive.');
                return;
            }
            console.log(`[RecordingSync] Found ${driveFiles.length} new recording(s) in Drive.`);
            let matched = 0;
            let unmatched = 0;
            // ── 3. Match & upsert each recording ─────────────────────────────
            for (const file of driveFiles) {
                try {
                    const existing = await prismaClient_1.default.recording.findUnique({
                        where: { driveFileId: file.driveFileId },
                        select: { id: true },
                    });
                    if (existing)
                        continue;
                    const classSessionId = await (0, googleDrive_service_1.matchRecordingToClass)(file);
                    if (classSessionId) {
                        await (0, googleDrive_service_1.upsertRecording)(classSessionId, file);
                        matched++;
                        console.log(`[RecordingSync] ✓ Matched "${file.fileName}" → class ${classSessionId}`);
                    }
                    else {
                        unmatched++;
                        console.warn(`[RecordingSync] ✗ Could not match "${file.fileName}" (Drive ID: ${file.driveFileId}) to any class session.`);
                    }
                }
                catch (fileError) {
                    console.error(`[RecordingSync] Error processing file "${file.fileName}":`, fileError);
                }
            }
            console.log(`[RecordingSync] Job complete. Matched: ${matched}, Unmatched: ${unmatched}`);
        }
        catch (error) {
            console.error('[RecordingSync] Job failed after all retries:', error.message);
            // ── 4. Log the failure to the database for manual review ─────────
            try {
                await prismaClient_1.default.failedJob.create({
                    data: {
                        jobName: 'recording_sync',
                        errorMessage: error.message || 'Unknown error',
                        errorStack: error.stack || null,
                        payload: { timestamp: new Date().toISOString() },
                        status: 'PENDING'
                    }
                });
                console.log('[RecordingSync] Logged failure to FailedJob table.');
            }
            catch (dbError) {
                console.error('[RecordingSync] Failed to write to FailedJob table:', dbError);
            }
        }
    });
    console.log('[RecordingSync] Scheduled recording sync job (every 15 minutes).');
};
exports.startRecordingSyncJob = startRecordingSyncJob;
