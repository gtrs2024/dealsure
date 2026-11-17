import { currentUser, json, publicUser } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
  const user = await currentUser(req);
  return json(res, 200, { user: user ? publicUser(user) : null });
}
