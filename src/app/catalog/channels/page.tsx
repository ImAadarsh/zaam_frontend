import { redirect } from 'next/navigation';

/** Legacy /bookmark URL — Channels module lives at /channels/dashboard. */
export default function CatalogChannelsRedirectPage() {
  redirect('/channels/dashboard');
}
