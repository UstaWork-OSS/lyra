import { LoadingState } from '@/components/LoadingState';

export default function Loading() {
  return (
    <main id="main" className="page" aria-busy="true">
      <LoadingState />
    </main>
  );
}
