import fs from 'fs';

/** Streams a file to `res`, honoring an HTTP Range header if present. */
export function streamFileWithRange(req, res, filePath, contentType) {
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ message: 'File not found on disk' });
  }
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const range = req.headers.range;

  if (range) {
    const [startStr, endStr] = range.replace(/bytes=/, '').split('-');
    const start = parseInt(startStr, 10);
    const end = endStr ? parseInt(endStr, 10) : total - 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': total, 'Accept-Ranges': 'bytes', 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  }
}
