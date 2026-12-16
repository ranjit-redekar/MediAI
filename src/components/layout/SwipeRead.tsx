import { useRef, useState, type ReactNode } from 'react';

export function SwipeRead({
  children,
  read,
  onRead,
}: {
  children: ReactNode;
  read: boolean;
  onRead: () => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const [offset, slide] = useState(0);
  return (
    <div className="relative overflow-hidden mb-3 rounded-2xl">
      {!read && offset > 0 && (
        <span className="absolute right-0 inset-y-0 grid place-items-center text-primary text-xs">Read</span>
      )}
      <div
        className="touch-pan-y transition-transform"
        style={{ transform: 'translateX(-' + offset + 'px)' }}
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current = read ? null : { x: t.clientX, y: t.clientY };
        }}
        onTouchMove={(e) => {
          const t = e.touches[0];
          const from = start.current;
          if (!from) return;
          if (Math.abs(from.y - t.clientY) > 30) {
            start.current = null;
            slide(0);
            return;
          }
          slide(Math.min(80, Math.max(0, from.x - t.clientX)));
        }}
        onTouchEnd={() => {
          if (offset >= 60) onRead();
          slide(0);
          start.current = null;
        }}
        onTouchCancel={() => {
          slide(0);
          start.current = null;
        }}
      >
        {children}
      </div>
    </div>
  );
}
