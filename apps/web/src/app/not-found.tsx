import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="space-y-1">
        <h1 className="text-lg font-semibold text-foreground">This page isn’t here</h1>
        <p className="max-w-sm text-sm text-muted-foreground">The link may be old, or the page may have moved.</p>
      </div>
      <Button asChild>
        <Link href="/">Go to Home</Link>
      </Button>
    </div>
  );
}
