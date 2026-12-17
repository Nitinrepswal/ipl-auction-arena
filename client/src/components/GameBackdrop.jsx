import { assetUrl } from '../utils/assetUrl.js';

export function GameBackdrop({ image = '/stadium/wankhede-night.jpg', accentColor = '#f59e0b' }) {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <img
        src={assetUrl(image)}
        alt=""
        className="h-full w-full object-cover object-center opacity-20 animate-stadium-pan"
      />
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 75% 45% at 50% 0%, ${accentColor}20, transparent 70%), radial-gradient(ellipse 65% 50% at 85% 15%, rgba(56,189,248,0.12), transparent 60%), linear-gradient(180deg, rgba(4,6,13,0.78) 0%, rgba(4,6,13,0.88) 45%, rgba(4,6,13,0.98) 100%)`,
        }}
      />
    </div>
  );
}
