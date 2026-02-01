import type { 
  ParkingStats, 
  ParkingZone, 
  ZoneDetail, 
  VehicleRecord, 
  HistoryItem
} from '@/types';

const API_BASE_URL = 'http://localhost:8081/api';

class ApiService {
  private async fetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });
    
    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }
    
    return response.json();
  }

  // Health check
  async healthCheck(): Promise<{ status: string }> {
    return this.fetch('/health');
  }

  // Statistics
  async getStats(): Promise<ParkingStats> {
    return this.fetch('/stats');
  }

  // Zones
  async getZones(): Promise<ParkingZone[]> {
    return this.fetch('/zones');
  }

  async getZoneDetail(zoneId: number): Promise<ZoneDetail> {
    return this.fetch(`/zones/${zoneId}`);
  }

  async createZone(name: string, capacity: number): Promise<{ success: boolean; zoneId?: number; error?: string }> {
    return this.fetch('/zones', {
      method: 'POST',
      body: JSON.stringify({ name, capacity }),
    });
  }

  async deleteZone(zoneId: number): Promise<{ success: boolean; error?: string }> {
    return this.fetch(`/zones/${zoneId}`, {
      method: 'DELETE',
    });
  }

  // Vehicle operations
  async allocateVehicle(licensePlate: string, zoneId: number): Promise<{ success: boolean; message?: string; error?: string }> {
    return this.fetch('/allocate', {
      method: 'POST',
      body: JSON.stringify({ licensePlate, zoneId }),
    });
  }

  async releaseVehicle(licensePlate: string): Promise<{ success: boolean; message?: string; error?: string }> {
    return this.fetch('/release', {
      method: 'POST',
      body: JSON.stringify({ licensePlate }),
    });
  }

  async findVehicle(licensePlate: string): Promise<{ found: boolean; zone?: string; slot?: string }> {
    return this.fetch(`/find/${licensePlate}`);
  }

  // Records and History
  async getRecords(): Promise<VehicleRecord[]> {
    return this.fetch('/records');
  }

  async getHistory(): Promise<HistoryItem[]> {
    return this.fetch('/history');
  }

  // Undo
  async undo(): Promise<{ success: boolean; error?: string }> {
    return this.fetch('/undo', {
      method: 'POST',
    });
  }
}

export const apiService = new ApiService();
