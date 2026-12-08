import type { Metadata } from 'next';
import { buildDemo } from '@/lib/demo-data';
import DemoView from '@/components/demo/demo-view';

export const metadata: Metadata = {
  title: 'Demo: Rajasthan Trip | TripSplit',
  description: 'A pre-filled TripSplit demo of a multi-stop trip with a late joiner. No login needed.',
};

/** Public, read-only demo. No login and no database: see src/lib/demo-data.ts. */
export default function DemoPage() {
  return <DemoView data={buildDemo()} />;
}
