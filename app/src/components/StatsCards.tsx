import { MapPin, LayoutGrid, Car, CheckCircle, Clock, XCircle } from 'lucide-react';
import type { ParkingStats } from '@/types';

interface StatsCardsProps {
  stats: ParkingStats;
}

interface StatCard {
  label: string;
  value: number;
  icon: React.ElementType;
  color: string;
  glowClass: string;
}

export function StatsCards({ stats }: StatsCardsProps) {
  const cards: StatCard[] = [
    {
      label: 'Total Zones',
      value: stats.totalZones,
      icon: MapPin,
      color: 'text-blue-400',
      glowClass: 'glow-blue',
    },
    {
      label: 'Total Slots',
      value: stats.totalSlots,
      icon: LayoutGrid,
      color: 'text-purple-400',
      glowClass: 'glow-purple',
    },
    {
      label: 'Occupied',
      value: stats.occupied,
      icon: Car,
      color: 'text-red-400',
      glowClass: 'glow-red',
    },
    {
      label: 'Available',
      value: stats.available,
      icon: CheckCircle,
      color: 'text-teal-400',
      glowClass: 'glow-teal',
    },
    {
      label: 'Active Vehicles',
      value: stats.activeVehicles,
      icon: Clock,
      color: 'text-yellow-400',
      glowClass: 'glow-yellow',
    },
    {
      label: 'Completed',
      value: stats.completed,
      icon: XCircle,
      color: 'text-cyan-400',
      glowClass: 'glow-cyan',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
      {cards.map((card, index) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="stat-card animate-slide-in"
            style={{ animationDelay: `${index * 0.05}s` }}
          >
            <div className="flex items-start justify-between">
              <div className={`stat-icon-wrapper bg-opacity-10 ${card.color.replace('text-', 'bg-')}`}>
                <Icon className={`w-5 h-5 ${card.color}`} />
              </div>
              <span className={`text-2xl font-bold ${card.color}`}>
                {card.value}
              </span>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">{card.label}</p>
          </div>
        );
      })}
    </div>
  );
}
