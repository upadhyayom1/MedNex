export function sendSuccess(req, res, data, statusCode = 200, metaExtra) {
  res.status(statusCode).json({
    data,
    meta: {
      requestId: req.requestId,
      ...metaExtra,
    },
  });
}

export function sendPaged(req, res, items, nextCursor, statusCode = 200) {
  res.status(statusCode).json({
    data: items,
    meta: {
      requestId: req.requestId,
      nextCursor,
    },
  });
}
