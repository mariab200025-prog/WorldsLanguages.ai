/**
 * Centralized official social links for WorldsLanguages.com & creator Sajid Khan.
 * Replace blank ("") URLs or set VITE_*_URL env variables when publishing new social channels.
 */

export interface SocialLinkEntry {
  id: 'youtube' | 'whatsapp' | 'facebook' | 'instagram' | 'tiktok';
  label: string;
  url: string;
  description: string;
}

function readSocialEnv(key: string): string {
  if (typeof import.meta === 'undefined') return '';
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const raw = env?.[key];
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

export const WHATSAPP_CHANNEL_URL =
  readSocialEnv('VITE_WHATSAPP_CHANNEL_URL') ||
  'https://whatsapp.com/channel/0029VbEMukCG3R3ZIPxSA41Y';

export const SOCIAL_LINKS: SocialLinkEntry[] = [
  {
    id: 'youtube',
    label: 'YouTube',
    url: readSocialEnv('VITE_YOUTUBE_URL'),
    description: 'Language tutorials, speaking sessions, and platform walkthroughs.',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Channel',
    url: WHATSAPP_CHANNEL_URL,
    description: 'Join our official WhatsApp Channel for daily speaking prompts, AI updates, and new feature releases.',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    url: readSocialEnv('VITE_FACEBOOK_URL'),
    description: 'Community updates, learner tips, and announcements.',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    url: readSocialEnv('VITE_INSTAGRAM_URL'),
    description: 'Visual grammar cards, phrases, and behind-the-scenes updates.',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    url: readSocialEnv('VITE_TIKTOK_URL'),
    description: 'Quick daily pronunciation and vocabulary clips.',
  },
];
