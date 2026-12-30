import type { NextRequest } from 'next/server';
import { api, authenticated, json } from '../../session';
import { uploadSheet } from '../../excel-upload';
const base = '/admin/question-bank/tools/';
export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.has('template')
    ? 'template'
    : 'export' + req.nextUrl.search;
  try {
    return await authenticated(
      req,
      (t) => api(base + path, undefined, t),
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
