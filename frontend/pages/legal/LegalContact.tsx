import { getFeedbackFormUrl } from '@/features/feedback';

export function LegalContact() {
  const email = import.meta.env.VITE_CONTACT_EMAIL?.trim();
  if (email && /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) {
    return <a href={`mailto:${email}`}>{email}</a>;
  }
  return <a href={getFeedbackFormUrl('legal')}>our feedback form</a>;
}
