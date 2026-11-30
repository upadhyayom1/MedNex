export function validate(schemas) {
  return (req, _res, next) => {
    const validated = {};

    if (schemas.params) {
      validated.params = schemas.params.parse(req.params);
    }
    if (schemas.query) {
      validated.query = schemas.query.parse(req.query);
    }
    if (schemas.body) {
      validated.body = schemas.body.parse(req.body ?? {});
    }

    req.validated = validated;
    next();
  };
}

export function isValidIanaTimezone(timezone) {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}
