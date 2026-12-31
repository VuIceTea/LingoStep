import { z } from 'zod';
const text = (max: number) => z.string().trim().min(1).max(max);
const url = text(400).pipe(z.url({ protocol: /^https?$/ }));
const social = (host: string) =>
  z.union([
    z.literal(''),
    url.refine((v) => {
      const u = new URL(v);
      return (
        !u.username &&
        !u.password &&
        (u.hostname === host || u.hostname.endsWith('.' + host))
      );
    }),
  ]);
export const siteSchema = z.strictObject({
  revision: z.int().min(0),
  name: text(60),
  url,
  slogan: text(160),
  desc: text(600),
  email: z.email().max(254),
  phone: text(40).regex(/^[+() .0-9-]+$/),
  address: text(250),
  hours: text(160),
  fb: social('facebook.com'),
  yt: social('youtube.com'),
  ig: social('instagram.com'),
  tt: social('tiktok.com'),
  on: z.boolean(),
  title: text(120),
  msg: text(800),
  until: z.union([z.literal(''), z.iso.datetime({ local: true })]),
  logo: z
    .string()
    .max(82000)
    .regex(/^(?:data:image\/webp;base64,[A-Za-z0-9+/]+=*)?$/),
});
export type SiteInput = z.infer<typeof siteSchema>;
