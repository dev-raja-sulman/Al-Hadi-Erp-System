import { GoogleDriveStorageProvider } from './GoogleDriveStorageProvider';
import type { StorageProvider } from './StorageProvider';

// Read configuration from environment variables
// In SvelteKit, you might also use $env/static/private
const CREDENTIALS_PATH = process.env.GOOGLE_DRIVE_CREDENTIALS_PATH || 'credentials.json';
const FOLDER_ID = process.env.GOOGLE_DRIVE_FOLDER_ID || 'fallback-folder-id';

/**
 * The configured storage provider for the application.
 * Currently uses Google Drive, but can easily be swapped 
 * for AWS S3 or another provider by changing the instantiation here.
 */
export const storageService: StorageProvider = new GoogleDriveStorageProvider(
	CREDENTIALS_PATH,
	FOLDER_ID
);

export type { StorageProvider };
