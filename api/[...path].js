import { json } from './_lib.js';

// Every real endpoint has its own file. This only answers unknown /api addresses.
export default function handler(req, res) { return json(res, 404, { error: 'Not found' }); }
