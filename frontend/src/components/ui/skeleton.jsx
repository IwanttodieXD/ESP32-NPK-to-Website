import { cn } from '../../utils/cn';

export function Skeleton({ className }) {
  return <div className={cn('animate-pulse rounded bg-line/70', className)} />;
}

export function SensorCardSkeleton() {
  return (
    <div className="h2-card p-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-7 w-7" />
      </div>
      <Skeleton className="mt-5 h-8 w-20" />
      <Skeleton className="mt-4 h-3 w-32" />
    </div>
  );
}
