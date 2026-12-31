import { api } from '../auth/session';
export async function GET() {
  return api('/website-settings');
}
