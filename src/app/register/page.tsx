import type { Metadata } from 'next';
import { AuthForm } from '@/features/auth/auth-form';
import { InviteCatcher } from '@/features/welcome';
export const metadata: Metadata = { title: 'Aramıza katıl' };
export default function Page() { return <><InviteCatcher /><AuthForm mode="register" /></>; }
