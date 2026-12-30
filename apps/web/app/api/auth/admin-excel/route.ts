import { uploadSheet } from '../excel-upload';
import type { NextRequest } from 'next/server';
import { api, authenticated, json, origin } from '../session';
const base = '/admin/tests/excel/';
export async function GET(req: NextRequest) {
  try {
    return await authenticated(
      req,
      (t) => api(base + 'template', undefined, t),
      true,
      true,
    );
  } catch {
    return json({}, 503);
  }
}
export function POST(req: NextRequest) {
  return uploadSheet(req, base);
}
