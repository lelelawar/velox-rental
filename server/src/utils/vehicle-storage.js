const { randomUUID } = require('crypto');
const { supabase, vehicleBucket } = require('../config/supabase-storage');

const extensionByMimeType = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const isVehicleStoragePath = (objectPath) =>
  typeof objectPath === 'string' &&
  /^vehicles\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(objectPath);

const removeVehicleObjects = async (images, bucketName = vehicleBucket) => {
  const paths = images
    .map((image) => image?.url)
    .filter(isVehicleStoragePath);

  if (paths.length === 0) return;

  const { error } = await supabase.storage.from(bucketName).remove(paths);
  if (error) {
    throw new Error(`Gagal menghapus foto kendaraan dari Supabase Storage: ${error.message}`);
  }
};

const uploadVehicleFilesToStorage = async (files, bucketName = vehicleBucket) => {
  const uploaded = [];

  try {
    for (const file of files) {
      const extension = extensionByMimeType[file.mimetype];
      if (!extension) throw new Error('Tipe file foto kendaraan tidak didukung');

      const objectPath = `vehicles/${randomUUID()}.${extension}`;
      const { error } = await supabase.storage.from(bucketName).upload(objectPath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });
      if (error) throw new Error(`Gagal mengunggah foto kendaraan ke Supabase Storage: ${error.message}`);

      uploaded.push({ path: objectPath, isPrimary: uploaded.length === 0 });
    }

    return uploaded;
  } catch (uploadError) {
    if (uploaded.length > 0) {
      const { error: cleanupError } = await supabase.storage
        .from(bucketName)
        .remove(uploaded.map((file) => file.path));
      if (cleanupError) {
        throw new Error(`${uploadError.message}; pembersihan file yang sudah terunggah juga gagal: ${cleanupError.message}`);
      }
    }
    throw uploadError;
  }
};

const withPublicVehicleImageUrls = (value) => {
  if (Array.isArray(value)) return value.map(withPublicVehicleImageUrls);
  if (!value || typeof value !== 'object') return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;

  const output = { ...value };
  for (const [key, child] of Object.entries(output)) {
    if (key === 'images' && Array.isArray(child)) {
      output[key] = child.map((image) => {
        if (!image || !isVehicleStoragePath(image.url)) return image;
        const { data } = supabase.storage.from(vehicleBucket).getPublicUrl(image.url);
        return { ...image, url: data.publicUrl };
      });
    } else if (child && typeof child === 'object') {
      output[key] = withPublicVehicleImageUrls(child);
    }
  }
  return output;
};

module.exports = {
  isVehicleStoragePath,
  removeVehicleObjects,
  uploadVehicleFilesToStorage,
  withPublicVehicleImageUrls,
};
