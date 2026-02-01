import { useState } from 'react';
import { Car, ArrowRight, LogOut, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ParkingZone, VehicleAction } from '@/types';

interface VehicleActionsProps {
  zones: ParkingZone[];
  selectedZone: number | null;
  onZoneSelect: (zoneId: number) => void;
  onAllocate: (licensePlate: string, zoneId: number) => Promise<void>;
  onRelease: (licensePlate: string) => Promise<void>;
}

export function VehicleActions({
  zones,
  selectedZone,
  onZoneSelect,
  onAllocate,
  onRelease,
}: VehicleActionsProps) {
  const [action, setAction] = useState<VehicleAction>('entry');
  const [licensePlate, setLicensePlate] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licensePlate.trim()) return;

    setIsLoading(true);
    try {
      if (action === 'entry') {
        if (selectedZone) {
          await onAllocate(licensePlate.trim().toUpperCase(), selectedZone);
          setLicensePlate('');
        }
      } else {
        await onRelease(licensePlate.trim().toUpperCase());
        setLicensePlate('');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-card/60 border border-border/50 rounded-xl overflow-hidden">
      {/* Action Toggle */}
      <div className="flex border-b border-border/50">
        <button
          onClick={() => setAction('entry')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-all duration-200 ${
            action === 'entry'
              ? 'bg-teal-500/20 text-teal-400 border-b-2 border-teal-500'
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
          }`}
        >
          <Car className="w-4 h-4" />
          Vehicle Entry
        </button>
        <button
          onClick={() => setAction('release')}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-all duration-200 ${
            action === 'release'
              ? 'bg-teal-500/20 text-teal-400 border-b-2 border-teal-500'
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
          }`}
        >
          <LogOut className="w-4 h-4" />
          Vehicle Release
        </button>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="p-5">
        <div className="flex items-center gap-2 mb-4">
          {action === 'entry' ? (
            <LogIn className="w-5 h-5 text-teal-400" />
          ) : (
            <LogOut className="w-5 h-5 text-teal-400" />
          )}
          <h3 className="text-lg font-semibold text-foreground">
            {action === 'entry' ? 'Vehicle Entry' : 'Vehicle Release'}
          </h3>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          {action === 'entry' && (
            <div className="space-y-2">
              <Label htmlFor="zone" className="text-sm font-medium text-foreground">
                Select Zone
              </Label>
              <Select
                value={selectedZone?.toString()}
                onValueChange={(value) => onZoneSelect(parseInt(value))}
              >
                <SelectTrigger className="input-field">
                  <SelectValue placeholder="Choose a zone" />
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  {zones.map((zone) => (
                    <SelectItem
                      key={zone.id}
                      value={zone.id.toString()}
                      className="text-foreground hover:bg-secondary focus:bg-secondary"
                    >
                      {zone.name} ({zone.available} available)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className={`space-y-2 ${action === 'release' ? 'md:col-span-2' : ''}`}>
            <Label htmlFor="plate" className="text-sm font-medium text-foreground">
              Plate Number
            </Label>
            <Input
              id="plate"
              type="text"
              placeholder="e.g., ABC-123"
              value={licensePlate}
              onChange={(e) => setLicensePlate(e.target.value)}
              className="input-field"
            />
          </div>
        </div>

        <Button
          type="submit"
          disabled={
            isLoading ||
            !licensePlate.trim() ||
            (action === 'entry' && !selectedZone)
          }
          className="w-full mt-4 btn-primary"
        >
          {isLoading ? (
            <span className="animate-spin">
              <Car className="w-4 h-4" />
            </span>
          ) : (
            <>
              {action === 'entry' ? 'Allocate Vehicle' : 'Release Vehicle'}
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </Button>
      </form>
    </div>
  );
}
