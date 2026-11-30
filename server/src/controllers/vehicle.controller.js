const prisma = require('../config/prisma');
const { vehicleSchema } = require('../validators/vehicle.validator');
const { success, error, paginated } = require('../utils/response');
const {
  removeVehicleObjects,
  uploadVehicleFilesToStorage,
  withPublicVehicleImageUrls,
} = require('../utils/vehicle-storage');

const removeUploadedFilesAfterFailure = async (files, originalError) => {
  if (files.length === 0) throw originalError;
  try {
    await removeVehicleObjects(files.map((file) => ({ url: file.path })));
  } catch (cleanupError) {
    throw new Error(`${originalError.message}; pembersihan foto baru dari Supabase Storage juga gagal: ${cleanupError.message}`);
  }
  throw originalError;
};

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 12, search, categoryId, status, transmission, minPrice, maxPrice, sortBy = 'createdAt', sortOrder = 'desc' } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = {};
    if (search) where.name = { contains: search };
    if (categoryId) where.categoryId = parseInt(categoryId);
    if (status) where.status = status;
    if (transmission) where.transmission = transmission;
    if (minPrice || maxPrice) {
      where.pricePerDay = {};
      if (minPrice) where.pricePerDay.gte = parseFloat(minPrice);
      if (maxPrice) where.pricePerDay.lte = parseFloat(maxPrice);
    }
    const [vehicles, total] = await Promise.all([
      prisma.vehicle.findMany({
        where, skip, take: parseInt(limit),
        include: {
          category: { select: { id: true, name: true } },
          images: { where: { isPrimary: true }, take: 1 },
          _count: { select: { reviews: true } }
        },
        orderBy: { [sortBy]: sortOrder }
      }),
      prisma.vehicle.count({ where })
    ]);
    return paginated(res, withPublicVehicleImageUrls(vehicles), { total, page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(total / parseInt(limit)) });
  } catch (err) { next(err); }
};

exports.getById = async (req, res, next) => {
  try {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: parseInt(req.params.id) },
      include: {
        category: true,
        images: true,
        reviews: { include: { user: { select: { id: true, name: true, avatar: true } } }, orderBy: { createdAt: 'desc' } },
        _count: { select: { reviews: true, bookings: true } }
      }
    });
    if (!vehicle) return error(res, 'Kendaraan tidak ditemukan', 404);
    return success(res, withPublicVehicleImageUrls(vehicle));
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const data = vehicleSchema.parse(req.body);
    const uploadedFiles = await uploadVehicleFilesToStorage(req.files || []);
    try {
      const full = await prisma.$transaction(async (tx) => {
        const vehicle = await tx.vehicle.create({
          data: {
            ...data,
            pricePerDay: parseFloat(data.pricePerDay),
            categoryId: parseInt(data.categoryId),
            capacity: parseInt(data.capacity),
            year: parseInt(data.year),
          }
        });
        if (uploadedFiles.length > 0) {
          await tx.vehicleImage.createMany({
            data: uploadedFiles.map((file) => ({ vehicleId: vehicle.id, url: file.path, isPrimary: file.isPrimary }))
          });
        }
        return tx.vehicle.findUnique({ where: { id: vehicle.id }, include: { images: true, category: true } });
      });
      return success(res, withPublicVehicleImageUrls(full), 'Kendaraan berhasil ditambahkan', 201);
    } catch (dbError) {
      await removeUploadedFilesAfterFailure(uploadedFiles, dbError);
    }
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    const existing = await prisma.vehicle.findUnique({ where: { id } });
    if (!existing) return error(res, 'Kendaraan tidak ditemukan', 404);
    const data = vehicleSchema.partial().parse(req.body);
    if (data.pricePerDay) data.pricePerDay = parseFloat(data.pricePerDay);
    if (data.categoryId) data.categoryId = parseInt(data.categoryId);
    if (data.capacity) data.capacity = parseInt(data.capacity);
    if (data.year) data.year = parseInt(data.year);
    const uploadedFiles = await uploadVehicleFilesToStorage(req.files || []);
    try {
      const vehicle = await prisma.$transaction(async (tx) => {
        await tx.vehicle.update({ where: { id }, data });
        if (uploadedFiles.length > 0) {
          await tx.vehicleImage.createMany({
            data: uploadedFiles.map((file) => ({ vehicleId: id, url: file.path, isPrimary: false }))
          });
        }
        return tx.vehicle.findUnique({ where: { id }, include: { images: true, category: true } });
      });
      return success(res, withPublicVehicleImageUrls(vehicle), 'Kendaraan berhasil diperbarui');
    } catch (dbError) {
      await removeUploadedFilesAfterFailure(uploadedFiles, dbError);
    }
  } catch (err) { next(err); }
};

exports.delete = async (req, res, next) => {
  try {
    const id = parseInt(req.params.id);
    const vehicle = await prisma.vehicle.findUnique({ where: { id }, include: { images: true } });
    if (!vehicle) return error(res, 'Kendaraan tidak ditemukan', 404);
    const activeBookings = await prisma.booking.count({
      where: { vehicleId: id, status: { in: ['PENDING', 'CONFIRMED', 'ACTIVE'] } }
    });
    if (activeBookings > 0) return error(res, 'Kendaraan tidak dapat dihapus karena memiliki pemesanan aktif', 400);
    await prisma.vehicle.delete({ where: { id } });
    try {
      await removeVehicleObjects(vehicle.images);
    } catch (storageError) {
      return error(res, `Kendaraan telah dihapus dari database, tetapi penghapusan file Storage gagal: ${storageError.message}`, 500);
    }
    return success(res, null, 'Kendaraan berhasil dihapus');
  } catch (err) { next(err); }
};

exports.deleteImage = async (req, res, next) => {
  try {
    const vehicleId = parseInt(req.params.id);
    const imageId = parseInt(req.params.imageId);
    const image = await prisma.vehicleImage.findFirst({ where: { id: imageId, vehicleId } });
    if (!image) return error(res, 'Gambar kendaraan tidak ditemukan', 404);
    await prisma.vehicleImage.delete({ where: { id: image.id } });
    try {
      await removeVehicleObjects([image]);
    } catch (storageError) {
      return error(res, `Record gambar telah dihapus, tetapi penghapusan file Storage gagal: ${storageError.message}`, 500);
    }
    return success(res, null, 'Gambar berhasil dihapus');
  } catch (err) { next(err); }
};
