/* eslint-disable @next/next/no-img-element */
export function CommunityAvatar({ name, logoUrl, size = 56 }: { name: string; logoUrl?: string | null; size?: number }) {
  const hue = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  return logoUrl
    ? <img src={logoUrl} alt="" width={size} height={size} className="shrink-0 rounded-2xl object-cover" style={{ width: size, height: size }} />
    : <div className="grid shrink-0 place-items-center rounded-2xl font-extrabold text-white" style={{ width: size, height: size, fontSize: size * 0.45, background: `linear-gradient(145deg, hsl(${hue} 90% 62%), hsl(${hue} 80% 40%))` }}>
        {name.charAt(0).toUpperCase()}
      </div>;
}
