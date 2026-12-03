function authorized(req) {
  const token = process.env.PANEL_TOKEN;
  if (!token) return false;

  const supplied = req.headers.authorization || '';
  const expected = `Bearer ${token}`;

  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);

  return a.length === b.length && timingSafeEqual(a, b);
}
