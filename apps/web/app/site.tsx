'use client';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { FaFacebook, FaYoutube, FaInstagram, FaTiktok } from 'react-icons/fa6';
export const defaults = {
  revision: 0,
  name: 'LingoStep',
  url: '',
  slogan: 'Mỗi ngày một bước tiến',
  desc: 'Nền tảng học tiếng Anh và luyện thi trực tuyến. Học theo lộ trình, luyện đề và ghi nhớ từ vựng cùng LingoStep.',
  email: '',
  phone: '',
  address: '',
  hours: '',
  fb: '',
  yt: '',
  ig: '',
  tt: '',
  title: 'LingoStep đang bảo trì',
  msg: 'Chúng mình đang nâng cấp hệ thống để bạn học tốt hơn. Cảm ơn bạn đã chờ đợi!',
  until: '',
  logo: '',
  on: false,
};
export type Site = typeof defaults;
const context = createContext(defaults);
export const useSite = () => useContext(context);
export function SiteProvider({
  initial,
  children,
}: {
  initial: Partial<Site>;
  children: ReactNode;
}) {
  const [site, set] = useState({ ...defaults, ...initial });
  const path = usePathname();
  useEffect(() => {
    function update(e: Event) {
      set((e as CustomEvent<Site>).detail);
    }
    window.addEventListener('site:update', update);
    const id = setInterval(async () => {
      if (!document.hidden)
        try {
          const res = await fetch('/api/website-settings', {
            cache: 'no-store',
          });
          if (res.ok) {
            const data = await res.json();
            set((old) =>
              data.revision > old.revision ? { ...defaults, ...data } : old,
            );
          }
        } catch {}
    }, 30000);
    return () => {
      clearInterval(id);
      window.removeEventListener('site:update', update);
    };
  }, []);
  return (
    <context.Provider value={site}>
      {site.on && !/^\/(admin|login)(\/|$)/.test(path) ? (
        <main
          style={{
            minHeight: '100vh',
            display: 'grid',
            placeItems: 'center',
            padding: 20,
          }}
        >
          <Maintenance site={site} />
        </main>
      ) : (
        children
      )}
    </context.Provider>
  );
}
export function SiteLogo({ admin = false }: { admin?: boolean }) {
  const d = useSite();
  return (
    <>
      <img
        alt=""
        style={{ objectFit: 'contain', width: admin ? 40 : 43, height: 43 }}
        src={d.logo || '/icon.svg'}
      />
      {d.name === 'LingoStep' ? (
        admin ? (
          <>
            Lingo<b>Step</b>
          </>
        ) : (
          <span>
            Lingo<span>Step</span>
          </span>
        )
      ) : (
        <span>{d.name}</span>
      )}
    </>
  );
}
export function Maintenance({ site: d }: { site: Site }) {
  return (
    <section
      style={{
        padding: '36px 24px',
        textAlign: 'center',
        background: '#eaf9f3',
        borderRadius: 24,
        maxWidth: 620,
        overflowWrap: 'anywhere',
        color: '#103d35',
      }}
    >
      <img alt={d.name} width="70" src={d.logo || '/icon.svg'} />
      <h2 style={{ marginBlock: 16 }}>{d.title}</h2>
      <p style={{ whiteSpace: 'pre-line', marginBottom: 16 }}>{d.msg}</p>
      {d.until && (
        <strong>
          Dự kiến trở lại lúc {new Date(d.until).toLocaleString('vi-VN')} (giờ
          Việt Nam)
        </strong>
      )}
      <p>{d.email}</p>
      <a href="/admin">Đăng nhập quản trị</a>
    </section>
  );
}
export function Social({ site: d }: { site: Site }) {
  return (
    <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
      {(['fb', 'yt', 'ig', 'tt'] as const).map((key, i) => {
        const Logo = [FaFacebook, FaYoutube, FaInstagram, FaTiktok][i],
          name = ['Facebook', 'YouTube', 'Instagram', 'TikTok'][i];
        return /^https?:\/\//i.test(d[key]) ? (
          <a
            key={key}
            aria-label={name}
            title={name}
            href={d[key]}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              background: '#ffffff24',
              borderRadius: '50%',
              width: 36,
              height: 36,
              display: 'grid',
              placeItems: 'center',
              color: 'white',
              margin: 0,
            }}
          >
            <Logo size={20} />
          </a>
        ) : null;
      })}
    </div>
  );
}
