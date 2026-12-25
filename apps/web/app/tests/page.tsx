import { api } from '../api/auth/session';
import Library, { type Exam } from './library';
export const metadata = { title: 'Thư viện đề thi | LingoStep' };
export const dynamic = 'force-dynamic';
async function load() {
  const rows: Exam[] = [];
  for (let page = 1; ; page++) {
    const res = await api('/tests/library/cards?limit=100&page=' + page);
    if (!res.ok) throw Error();
    const data = await res.json();
    rows.push(...data.data);
    if (!data.meta.hasNextPage) return rows;
  }
}
export default async function Page() {
  return <Library rows={await load().catch(() => null)} />;
}
