import { redirect } from 'next/navigation';

export default function SecuritySettingsPage(): never {
  redirect('/profile');
}
