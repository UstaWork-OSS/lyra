import type { Metadata } from 'next';
import { HomeScreen } from './_components/HomeScreen';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function HomePage() {
  return (
    <main id="main" className="page">
      <HomeScreen />
    </main>
  );
}
