import { initials } from '@/lib/format';

export function Avatar({ user }: { user: { id: string; name: string } }) {
  const hue = [...user.id].reduce((sum, char) => sum + char.charCodeAt(0) * 47, 0) % 360;
  return (
    <span className="avatar" style={{ background: `oklch(0.9 0.06 ${hue})`, color: `oklch(0.38 0.09 ${hue})` }} aria-hidden>
      {initials(user.name)}
    </span>
  );
}
