import multer from 'multer';
import path from 'path';
import fs from 'fs';

const uploadDir = path.join(process.cwd(), 'uploads', 'videos');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const allowedMimes = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
];

const fileFilter = (req, file, cb) => {
  if (allowedMimes.includes(file.mimetype)) cb(null, true);
  else cb(new Error('Unsupported file type. Use MP4, WebM, MOV, or MKV.'));
};

export const uploadVideo = multer({
  storage,
  fileFilter,
  limits: { fileSize: 4 * 1024 * 1024 * 1024 },
});
