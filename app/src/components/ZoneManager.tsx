import { useState } from 'react';
import { Plus, Trash2, MapPin, Users, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { ParkingZone } from '@/types';

interface ZoneManagerProps {
  zones: ParkingZone[];
  onCreateZone: (name: string, capacity: number) => Promise<void>;
  onDeleteZone: (zoneId: number) => Promise<void>;
}

export function ZoneManager({ zones, onCreateZone, onDeleteZone }: ZoneManagerProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneCapacity, setNewZoneCapacity] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [zoneToDelete, setZoneToDelete] = useState<number | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZoneName.trim() || !newZoneCapacity.trim()) return;

    const capacity = parseInt(newZoneCapacity);
    if (capacity <= 0 || capacity > 1000) return;

    setIsCreating(true);
    try {
      await onCreateZone(newZoneName.trim(), capacity);
      setNewZoneName('');
      setNewZoneCapacity('');
      setIsDialogOpen(false);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (zoneId: number) => {
    await onDeleteZone(zoneId);
    setZoneToDelete(null);
  };

  const getOccupancyColor = (rate: number) => {
    if (rate >= 90) return 'bg-red-500';
    if (rate >= 70) return 'bg-yellow-500';
    if (rate >= 50) return 'bg-orange-500';
    return 'bg-teal-500';
  };

  return (
    <div className="space-y-6">
      {/* Create Zone Button */}
      <div className="flex justify-end">
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="btn-primary">
              <Plus className="w-4 h-4" />
              Create New Zone
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-card border-border text-foreground">
            <DialogHeader>
              <DialogTitle>Create New Zone</DialogTitle>
              <DialogDescription className="text-muted-foreground">
                Add a new parking zone with a specified capacity.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate}>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Zone Name</Label>
                  <Input
                    id="name"
                    placeholder="e.g., VIP Cars"
                    value={newZoneName}
                    onChange={(e) => setNewZoneName(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="capacity">Initial Capacity (Max 100)</Label>
                  <Input
                    id="capacity"
                    type="number"
                    min="1"
                    max="100"
                    placeholder="e.g., 20"
                    value={newZoneCapacity}
                    onChange={(e) => setNewZoneCapacity(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsDialogOpen(false)}
                  className="btn-secondary"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isCreating || !newZoneName.trim() || !newZoneCapacity.trim()}
                  className="btn-primary"
                >
                  {isCreating ? (
                    <span className="animate-spin">+</span>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Create Zone
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Zones Grid */}
      {zones.length === 0 ? (
        <div className="bg-card/40 border border-border/50 rounded-xl p-12 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
            <MapPin className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold text-foreground mb-2">No Zones Created</h3>
          <p className="text-sm text-muted-foreground max-w-sm">
            Create your first parking zone to start managing vehicle parking
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {zones.map((zone, index) => (
            <div
              key={zone.id}
              className="zone-card animate-slide-in"
              style={{ animationDelay: `${index * 0.05}s` }}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-teal-500/20 flex items-center justify-center">
                    <MapPin className="w-5 h-5 text-teal-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">{zone.name}</h3>
                    <p className="text-xs text-muted-foreground">ID: {zone.id}</p>
                  </div>
                </div>
                <button
                  onClick={() => setZoneToDelete(zone.id)}
                  disabled={zone.occupied > 0}
                  className="p-2 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  title={zone.occupied > 0 ? 'Cannot delete zone with occupied slots' : 'Delete zone'}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-4 mb-4">
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
                    <Users className="w-3 h-3" />
                    <span className="text-xs">Capacity</span>
                  </div>
                  <p className="text-lg font-semibold text-foreground">{zone.capacity}</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-red-400 mb-1">
                    <AlertCircle className="w-3 h-3" />
                    <span className="text-xs">Occupied</span>
                  </div>
                  <p className="text-lg font-semibold text-red-400">{zone.occupied}</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-teal-400 mb-1">
                    <CheckCircle className="w-3 h-3" />
                    <span className="text-xs">Available</span>
                  </div>
                  <p className="text-lg font-semibold text-teal-400">{zone.available}</p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Occupancy</span>
                  <span className="font-medium text-foreground">{zone.occupancyRate.toFixed(1)}%</span>
                </div>
                <div className="progress-bar">
                  <div
                    className={`progress-fill ${getOccupancyColor(zone.occupancyRate)}`}
                    style={{ width: `${zone.occupancyRate}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={zoneToDelete !== null} onOpenChange={() => setZoneToDelete(null)}>
        <DialogContent className="bg-card border-border text-foreground">
          <DialogHeader>
            <DialogTitle>Delete Zone</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Are you sure you want to delete this zone? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setZoneToDelete(null)}
              className="btn-secondary"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => zoneToDelete && handleDelete(zoneToDelete)}
              className="bg-red-500 hover:bg-red-600 text-white"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
