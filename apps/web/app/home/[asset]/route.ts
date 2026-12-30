export async function GET(
  _: Request,
  { params }: { params: Promise<{ asset: string }> },
) {
  const { asset } = await params;
  const id = /^cover-([a-f0-9-]{36})\.webp$/i.exec(asset)?.[1];
  if (!id) return new Response(null, { status: 404 });
  const res = await fetch(
    (process.env.LINGOSTEP_API_URL || 'http://127.0.0.1:3000/api/v1') +
      '/course-covers/' +
      id,
    { redirect: 'error' },
  );
  if (!res.ok) return new Response(null, { status: res.status });
  return new Response(res.body, {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
