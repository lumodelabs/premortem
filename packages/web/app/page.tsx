import type { Metadata } from 'next';
import { Landing } from '../components/Landing';

export const metadata: Metadata = {
  title: 'premortem: see why a Mina transaction fails before you send it',
  description: 'premortem runs your Mina zkApp transaction against the real chain state and shows which update fails, and why, before you send it.',
};

export default function Page() {
  return <Landing />;
}
