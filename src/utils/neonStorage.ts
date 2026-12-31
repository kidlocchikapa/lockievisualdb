import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import * as fs from 'fs';
import * as path from 'path';

function getBucket() {
  return process.env.AWS_S3_BUCKET || 'uploads';
}

function getRegion() {
  return process.env.AWS_REGION || 'us-east-2';
}

function getEndpoint() {
  return process.env.AWS_ENDPOINT_URL_S3;
}

export function isNeonStorageEnabled(): boolean {
  return Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY && getEndpoint());
}

function getClient() {
  return new S3Client({
    region: getRegion(),
    endpoint: getEndpoint(),
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID as string,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY as string,
    },
  });
}

function guessContentType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  const map: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.pdf': 'application/pdf' };
  return map[ext] || 'application/octet-stream';
}

export async function uploadFileToNeonStorage(localFilePath: string, keyPrefix = 'uploads'): Promise<string | null> {
  if (!isNeonStorageEnabled()) return null;
  const fileName = path.basename(localFilePath);
  const key = `${keyPrefix}/${Date.now()}-${fileName}`;
  const body = fs.readFileSync(localFilePath);
  const client = getClient();
  await client.send(new PutObjectCommand({
    Bucket: getBucket(),
    Key: key,
    Body: body,
    ContentType: guessContentType(fileName),
  }));
  // Return app-served media path (bucket is private; backend proxies it)
  return `/media/${key}`;
}

export async function getNeonStorageObject(key: string): Promise<{ body: any; contentType?: string } | null> {
  if (!isNeonStorageEnabled()) return null;
  const client = getClient();
  const res = await client.send(new GetObjectCommand({ Bucket: getBucket(), Key: key }));
  return { body: res.Body, contentType: res.ContentType };
}
