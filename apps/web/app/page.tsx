import { api } from './api/auth/session';
import Home from './landing';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const data = await api('/homepage')
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  return <Home content={data?.published ?? null} />;
}
