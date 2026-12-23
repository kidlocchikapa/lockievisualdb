import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import * as fs from 'fs';
import * as path from 'path';

const bucket = process.env.AWS_S3_BUCKET || 'uploads';
const region = process.env.AWS_REGION || 'us-east-2';
const endpoint = process.env.AWS_ENDPOINT_URL_S3;

export function isNeonStorageEnabled(): boolean {
  return Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY && endpoint);
}

function getClient() {
  return new S3Client({
    region,
    endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID as string,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY as string,
    },
  });
}

export async function uploadFileToNeonStorage(localFilePath: string, keyPrefix = 'uploads'): Promise<string | null> {
  if (!isNeonStorageEnabled()) return null;
  const fileName = path.basename(localFilePath);
  const key = `${keyPrefix}/${Date.now()}-${fileName}`;
  const body = fs.readFileSync(localFilePath);
  const client = getClient();
  await client.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
  }));
  // S3-compatible object URL
  const base = endpoint?.replace(/\/$/, '') || '';
  return `${base}/${bucket}/${key}`;
}
