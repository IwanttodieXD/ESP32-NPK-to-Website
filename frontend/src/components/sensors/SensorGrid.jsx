import { SensorCard } from './SensorCard';
import { SensorCardSkeleton } from '../ui/skeleton';

export function SensorGrid({ cards, loading = false, compact = false }) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <SensorCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((sensor) => (
        <SensorCard key={sensor.key} sensor={sensor} compact={compact} />
      ))}
    </div>
  );
}
