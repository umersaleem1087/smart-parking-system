import { useState, useEffect } from 'react';
import { MapPin, Search, Car, AlertCircle } from 'lucide-react';
import { apiService } from '@/services/api';
import type { ParkingZone, ZoneDetail } from '@/types';

interface ParkingMapProps {
  zones: ParkingZone[];
  selectedZone: number | null;
  onZoneSelect: (zoneId: number) => void;
}

export function ParkingMap({ zones, selectedZone, onZoneSelect }: ParkingMapProps) {
  const [zoneDetail, setZoneDetail] = useState<ZoneDetail | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (selectedZone) {
      loadZoneDetail(selectedZone);
    }
  }, [selectedZone, zones]);

  const loadZoneDetail = async (zoneId: number) => {
    setIsLoading(true);
    try {
      const detail = await apiService.getZoneDetail(zoneId);
      setZoneDetail(detail);
    } catch (error) {
      console.error('Failed to load zone detail:', error);
    } finally {
      setIsLoading(false);
    }
  };

  if (!selectedZone) {
    return (
      <div className="bg-card/40 border border-border/50 rounded-xl p-12 flex flex-col items-center justify-center text-center min-h-[300px]">
        <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
          <Search className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-2">Select a Zone</h3>
        <p className="text-sm text-muted-foreground max-w-sm">
          Choose a zone from the dropdown to view its parking map
        </p>
      </div>
    );
  }

  return (
    <div className="bg-card/40 border border-border/50 rounded-xl p-6">
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-500"></div>
        </div>
      ) : zoneDetail ? (
        <>
          {/* Zone Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-teal-500/20 flex items-center justify-center">
                <MapPin className="w-5 h-5 text-teal-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-foreground">{zoneDetail.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {zoneDetail.occupied} / {zoneDetail.capacity} slots occupied
                </p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-teal-400">
                {zoneDetail.occupancyRate.toFixed(1)}%
              </div>
              <div className="text-xs text-muted-foreground">Occupancy</div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="progress-bar mb-6">
            <div
              className="progress-fill bg-gradient-to-r from-teal-500 to-teal-400"
              style={{ width: `${zoneDetail.occupancyRate}%` }}
            />
          </div>

          {/* Slots Grid */}
          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-3">
            {zoneDetail.slots.map((slot, index) => (
              <div
                key={slot.id}
                className={`
                  relative aspect-square rounded-lg border-2 flex flex-col items-center justify-center
                  transition-all duration-300 hover:scale-105 cursor-pointer
                  ${
                    slot.status === 'available'
                      ? 'slot-available border-dashed hover:bg-teal-500/30'
                      : 'slot-occupied hover:bg-red-500/30'
                  }
                `}
                style={{ animationDelay: `${index * 0.02}s` }}
              >
                <Car className={`w-5 h-5 ${slot.status === 'available' ? 'opacity-50' : ''}`} />
                <span className="text-[10px] mt-1 font-medium">
                  {slot.slotNumber.split('-').pop()}
                </span>
                {slot.status === 'occupied' && slot.occupiedBy && (
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-card border border-border px-2 py-1 rounded text-xs whitespace-nowrap opacity-0 hover:opacity-100 transition-opacity z-10">
                    {slot.occupiedBy}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Legend */}
          <div className="flex items-center justify-center gap-6 mt-6 pt-6 border-t border-border/30">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-teal-500/20 border border-teal-500/50 border-dashed"></div>
              <span className="text-sm text-muted-foreground">Available</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-red-500/20 border border-red-500/50"></div>
              <span className="text-sm text-muted-foreground">Occupied</span>
            </div>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-center py-12">
          <AlertCircle className="w-8 h-8 text-muted-foreground" />
        </div>
      )}
    </div>
  );
}
