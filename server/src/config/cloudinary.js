import { v2 as cloudinary } from 'cloudinary';
import { env, cloudinaryConfigured } from './env.js';

if (cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });
}

export { cloudinary, cloudinaryConfigured };

export function uploadBuffer(buffer, { folder = env.cloudinaryFolder, resourceType = 'image' } = {}) {
  if (!cloudinaryConfigured) {
    const err = new Error('Cloudinary is not configured on the server.');
    err.status = 503;
    err.code = 'CLOUDINARY_NOT_CONFIGURED';
    return Promise.reject(err);
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
        transformation: [{ quality: 'auto:good', fetch_format: 'auto' }],
      },
      (error, result) => {
        if (error) return reject(error);
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
        });
      }
    );
    stream.end(buffer);
  });
}

export async function destroyAsset(publicId, { resourceType = 'image' } = {}) {
  if (!publicId || !cloudinaryConfigured) return { result: 'skipped' };
  try {
    return await cloudinary.uploader.destroy(publicId, { resource_type: resourceType, invalidate: true });
  } catch (err) {
    console.error('[cloudinary] destroy failed:', err.message);
    return { result: 'error' };
  }
}
