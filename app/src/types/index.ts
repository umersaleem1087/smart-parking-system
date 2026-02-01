export interface ParkingStats {
  totalZones: number;
  totalSlots: number;
  occupied: number;
  available: number;
  activeVehicles: number;
  completed: number;
}

export interface ParkingZone {
  id: number;
  name: string;
  capacity: number;
  occupied: number;
  available: number;
  occupancyRate: number;
}

export interface ParkingSlot {
  id: number;
  slotNumber: string;
  status: 'available' | 'occupied';
  occupiedBy: string;
}

export interface ZoneDetail extends ParkingZone {
  slots: ParkingSlot[];
}

export interface VehicleRecord {
  id: number;
  licensePlate: string;
  zoneId: number;
  slotId: number;
  entryTime: string;
  exitTime?: string;
  status: 'active' | 'completed';
}

export interface HistoryItem {
  id: number;
  licensePlate: string;
  zoneName: string;
  entryTime: string;
  exitTime?: string;
  status: 'active' | 'completed';
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export type TabType = 'parking-map' | 'zone-manager' | 'history';
export type VehicleAction = 'entry' | 'release';
