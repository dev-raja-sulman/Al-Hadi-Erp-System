"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.upsertRecording = exports.matchRecordingToClass = exports.findNewRecordings = void 0;
const googleapis_1 = require("googleapis");
const prismaClient_1 = __importDefault(require("../prismaClient"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const useMock = () => {
    const credsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (!credsPath)
        return true;
    try {
        return !fs_1.default.existsSync(path_1.default.resolve(credsPath));
    }
    catch (e) {
        return true;
    }
};
/**
 * Google Drive service for discovering Meet recordings.
 *
 * How Google Meet recordings land in Drive:
 *   - Google Workspace automatically saves Meet recordings to the organizer's
 *     Google Drive under "Meet Recordings" folder.
 *   - File names follow the pattern: "<Meeting title> (<date>)"
 *   - The file's `spaces` include "drive" and it has mimeType "video/mp4".
 *
 * This service uses a Service Account with Domain-Wide Delegation to query
 * Drive on behalf of the organizer and discover new recording files.
 */
// ─── Auth ────────────────────────────────────────────────────────────────────
const getDriveAuthClient = () => {
    return new googleapis_1.google.auth.GoogleAuth({
        keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
        scopes: ['https://www.googleapis.com/auth/drive.readonly'],
        // subject: 'admin@yourdomain.com' // Required for Domain-Wide Delegation
    });
};
const getDriveClient = () => {
    const auth = getDriveAuthClient();
    return googleapis_1.google.drive({ version: 'v3', auth });
};
// ─── Core Functions ──────────────────────────────────────────────────────────
/**
 * Discovers newly uploaded video/mp4 files in the Google Workspace Drive
 * that were created after the given `since` date.
 */
const findNewRecordings = async (since) => {
    if (useMock()) {
        console.log('[Mock Google Drive] Credentials not found. Returning mock recordings.');
        // Return an empty array or fake data so the job doesn't crash
        return [];
    }
    const drive = getDriveClient();
    // Build a query that finds video files in "Meet Recordings" folders created after `since`.
    // Google Meet always saves recordings as video/mp4.
    const sinceRfc3339 = since.toISOString();
    const query = [
        `mimeType = 'video/mp4'`,
        `createdTime > '${sinceRfc3339}'`,
        `trashed = false`,
    ].join(' and ');
    const recordings = [];
    let pageToken;
    do {
        const res = await drive.files.list({
            q: query,
            fields: 'nextPageToken, files(id, name, mimeType, size, webViewLink, createdTime, videoMediaMetadata)',
            pageSize: 100,
            orderBy: 'createdTime desc',
            ...(pageToken ? { pageToken } : {}),
        });
        const files = res.data.files || [];
        for (const file of files) {
            if (!file.id || !file.name || !file.webViewLink)
                continue;
            recordings.push({
                driveFileId: file.id,
                fileName: file.name,
                mimeType: file.mimeType || 'video/mp4',
                fileSizeBytes: file.size ? BigInt(file.size) : null,
                shareableLink: file.webViewLink,
                durationMs: file.videoMediaMetadata?.durationMillis
                    ? BigInt(file.videoMediaMetadata.durationMillis)
                    : null,
                recordedAt: file.createdTime ? new Date(file.createdTime) : null,
            });
        }
        pageToken = res.data.nextPageToken || undefined;
    } while (pageToken);
    return recordings;
};
exports.findNewRecordings = findNewRecordings;
/**
 * Attempt to match a Drive recording file to a ClassSession.
 *
 * Matching strategy (multi-signal, best-effort):
 *   1. **Meet code in filename** — Google Meet names recordings like
 *      "abc-defg-hij (2026-08-31 …)".  We extract that code and compare
 *      against `classSession.googleMeetLink`.
 *   2. **Time overlap** — The file's `recordedAt` should fall within
 *      (scheduledStartTime − 15 min) .. (scheduledEndTime + 60 min) to
 *      account for early joins and processing delay.
 *
 * Returns the matched classSessionId or null.
 */
const matchRecordingToClass = async (recording) => {
    // Strategy 1: Extract a meet-code-like pattern from the filename
    // Google Meet codes look like "abc-defg-hij"
    const meetCodeMatch = recording.fileName.match(/([a-z]{3,4}-[a-z]{3,4}-[a-z]{3,4})/i);
    if (meetCodeMatch) {
        const meetCode = meetCodeMatch[1].toLowerCase();
        // Find a class whose googleMeetLink contains this code
        const matchedClass = await prismaClient_1.default.classSession.findFirst({
            where: {
                googleMeetLink: { contains: meetCode, mode: 'insensitive' },
                status: { in: ['COMPLETED', 'SCHEDULED'] },
            },
            select: { id: true },
        });
        if (matchedClass)
            return matchedClass.id;
    }
    // Strategy 2: Time-based fallback — find a COMPLETED class whose scheduled
    // window overlaps with the recording's creation time.
    if (recording.recordedAt) {
        const fifteenMinBefore = new Date(recording.recordedAt.getTime() - 15 * 60 * 1000);
        const sixtyMinAfter = new Date(recording.recordedAt.getTime() + 60 * 60 * 1000);
        const timeMatchedClass = await prismaClient_1.default.classSession.findFirst({
            where: {
                status: 'COMPLETED',
                scheduledStartTime: { lte: sixtyMinAfter },
                scheduledEndTime: { gte: fifteenMinBefore },
                googleMeetLink: { not: null },
                // Exclude classes that already have a recording with this driveFileId
                recordings: { none: { driveFileId: recording.driveFileId } },
            },
            orderBy: { scheduledStartTime: 'desc' },
            select: { id: true },
        });
        if (timeMatchedClass)
            return timeMatchedClass.id;
    }
    return null;
};
exports.matchRecordingToClass = matchRecordingToClass;
/**
 * Upsert a recording into the database (idempotent on driveFileId).
 */
const upsertRecording = async (classSessionId, recording) => {
    return prismaClient_1.default.recording.upsert({
        where: { driveFileId: recording.driveFileId },
        create: {
            classSessionId,
            driveFileId: recording.driveFileId,
            fileName: recording.fileName,
            mimeType: recording.mimeType,
            fileSizeBytes: recording.fileSizeBytes,
            shareableLink: recording.shareableLink,
            durationMs: recording.durationMs,
            recordedAt: recording.recordedAt,
        },
        update: {
            // Update metadata in case the file was re-processed or sharing changed
            fileName: recording.fileName,
            shareableLink: recording.shareableLink,
            fileSizeBytes: recording.fileSizeBytes,
            durationMs: recording.durationMs,
        },
    });
};
exports.upsertRecording = upsertRecording;
