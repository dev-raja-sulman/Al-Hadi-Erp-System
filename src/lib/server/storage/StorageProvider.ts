export interface StorageProvider {
	/**
	 * Uploads a file to the storage provider.
	 * @param fileBuffer The file content as a Buffer.
	 * @param fileName The desired name of the file (or path).
	 * @param mimeType The MIME type of the file.
	 * @returns A promise that resolves to the provider-specific file ID or URI.
	 */
	upload(fileBuffer: Buffer, fileName: string, mimeType: string): Promise<string>;

	/**
	 * Generates a signed URL or temporary access URL for a file.
	 * @param fileId The provider-specific file ID or URI.
	 * @param expiresInSeconds The number of seconds until the URL expires.
	 * @returns A promise that resolves to the access URL.
	 */
	getSignedUrl(fileId: string, expiresInSeconds?: number): Promise<string>;

	/**
	 * Deletes a file from the storage provider.
	 * @param fileId The provider-specific file ID or URI.
	 * @returns A promise that resolves when the file is deleted.
	 */
	delete(fileId: string): Promise<void>;
}
