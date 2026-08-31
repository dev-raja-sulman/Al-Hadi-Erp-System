import { google, drive_v3 } from 'googleapis';
import { Readable } from 'stream';
import type { StorageProvider } from './StorageProvider';

export class GoogleDriveStorageProvider implements StorageProvider {
	private drive: drive_v3.Drive;
	private folderId: string;

	constructor(credentialsJsonPath: string, folderId: string) {
		const auth = new google.auth.GoogleAuth({
			keyFile: credentialsJsonPath,
			scopes: ['https://www.googleapis.com/auth/drive'],
		});

		this.drive = google.drive({ version: 'v3', auth });
		this.folderId = folderId;
	}

	async upload(fileBuffer: Buffer, fileName: string, mimeType: string): Promise<string> {
		const stream = new Readable();
		stream.push(fileBuffer);
		stream.push(null);

		const fileMetadata = {
			name: fileName,
			parents: [this.folderId],
		};

		const media = {
			mimeType: mimeType,
			body: stream,
		};

		const response = await this.drive.files.create({
			requestBody: fileMetadata,
			media: media,
			fields: 'id',
		});

		if (!response.data.id) {
			throw new Error('Failed to upload file to Google Drive');
		}

		return response.data.id;
	}

	async getSignedUrl(fileId: string, expiresInSeconds?: number): Promise<string> {
		// Note: Google Drive handles signed URLs differently than AWS S3.
		// Usually, we grant reader access or fetch the webViewLink.
		// For the sake of the interface, we'll return the webViewLink.
		
		const response = await this.drive.files.get({
			fileId: fileId,
			fields: 'webViewLink, webContentLink',
		});

		const link = response.data.webViewLink || response.data.webContentLink;
		if (!link) {
			throw new Error('Could not retrieve URL for Google Drive file');
		}

		return link;
	}

	async delete(fileId: string): Promise<void> {
		await this.drive.files.delete({
			fileId: fileId,
		});
	}
}
