import { memo } from 'react';
import { SOCIAL_LINKS, type SocialLinkEntry } from '../config/socialLinks';

interface SocialIconsBarProps {
  variant?: 'bottom-right' | 'desktop-rail' | 'mobile-bar';
}

function renderPlatformIcon(id: SocialLinkEntry['id']) {
  const cls = 'h-[17px] w-[17px] shrink-0';
  switch (id) {
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="currentColor" aria-hidden="true">
          <path d="M23.5 6.2a3.01 3.01 0 0 0-2.12-2.13C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.52A3.01 3.01 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3.01 3.01 0 0 0 2.12 2.13c1.88.52 9.38.52 9.38.52s7.5 0 9.38-.52a3.01 3.01 0 0 0 2.12-2.13A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8ZM9.6 15.57V8.43L15.85 12 9.6 15.57Z" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="currentColor" aria-hidden="true">
          <path d="M12.04 2a9.95 9.95 0 0 0-8.48 15.17L2 22l5-1.31A9.96 9.96 0 1 0 12.04 2Zm5.82 14.08c-.24.68-1.42 1.3-1.97 1.38-.5.07-1.14.1-1.84-.12-.43-.14-.98-.32-1.69-.63-2.98-1.29-4.92-4.32-5.07-4.52-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.38.79-.38h.57c.18 0 .43-.07.67.51.25.6.85 2.07.92 2.22.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.31-.13.61.18.3.8 1.32 1.72 2.14 1.18 1.05 2.18 1.38 2.48 1.53.3.15.48.13.66-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.22.58.35.07.12.07.72-.17 1.4Z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="currentColor" aria-hidden="true">
          <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.1 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.78l-.44 2.9h-2.34V22c4.78-.76 8.43-4.92 8.43-9.94Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="currentColor" aria-hidden="true">
          <path d="M7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2Zm0 2A3.5 3.5 0 0 0 4 7.5v9A3.5 3.5 0 0 0 7.5 20h9a3.5 3.5 0 0 0 3.5-3.5v-9A3.5 3.5 0 0 0 16.5 4h-9Zm9.75 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" className={cls} fill="currentColor" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 1 1-2.88-2.88c.31 0 .61.05.9.14V9.4a6.35 6.35 0 0 0-.9-.07A6.33 6.33 0 1 0 15.82 15.6V8.69a8.2 8.2 0 0 0 4.78 1.52V6.77c-.34 0-.68-.03-1.01-.08Z" />
        </svg>
      );
  }
}

const ACTIVE_HOVER_CLASS: Record<SocialLinkEntry['id'], string> = {
  youtube: 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50',
  whatsapp: 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/50',
  facebook: 'text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50',
  instagram: 'text-pink-600 hover:bg-pink-50 dark:text-pink-400 dark:hover:bg-pink-950/50',
  tiktok: 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
};

export const SocialIconsBar = memo(function SocialIconsBar(_props: SocialIconsBarProps) {
  return (
    <nav
      aria-label="Official social media channels"
      data-testid="social-bar-bottom-right"
      className="fixed right-3 bottom-3 z-30 flex flex-row items-center gap-1 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-md backdrop-blur-xs dark:border-slate-800 dark:bg-[#0F1624]/95"
    >
      {SOCIAL_LINKS.map((item) => {
        const cleanUrl = item.url.trim();
        const isActiveUrl = /^https?:\/\//i.test(cleanUrl);
        const baseItemClass =
          'flex h-8 w-8 items-center justify-center rounded-xl transition-colors sm:h-9 sm:w-9';

        if (isActiveUrl) {
          return (
            <a
              key={item.id}
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={item.label}
              title={item.label}
              className={`${baseItemClass} ${ACTIVE_HOVER_CLASS[item.id]}`}
            >
              {renderPlatformIcon(item.id)}
            </a>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            disabled
            aria-label={`${item.label} (coming soon)`}
            title={`${item.label} (coming soon)`}
            className={`${baseItemClass} cursor-not-allowed text-slate-400/75 opacity-60 dark:text-slate-500/75`}
          >
            {renderPlatformIcon(item.id)}
          </button>
        );
      })}
    </nav>
  );
});
