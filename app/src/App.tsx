import { useState, useEffect, useCallback } from 'react';
import { toast, Toaster } from 'sonner';
import { Header } from '@/components/Header';
import { StatsCards } from '@/components/StatsCards';
import { VehicleActions } from '@/components/VehicleActions';
import { ParkingMap } from '@/components/ParkingMap';
import { ZoneManager } from '@/components/ZoneManager';
import { History } from '@/components/History';
import { apiService } from '@/services/api';
import type { ParkingStats, ParkingZone, HistoryItem, TabType } from '@/types';
import './App.css';

// Auto-refresh configuration (removed - no longer needed)

function App() {
  const [activeTab, setActiveTab] = useState<TabType>('parking-map');
  const [stats, setStats] = useState<ParkingStats>({
    totalZones: 0,
    totalSlots: 0,
    occupied: 0,
    available: 0,
    activeVehicles: 0,
    completed: 0,
  });
  const [zones, setZones] = useState<ParkingZone[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [selectedZone, setSelectedZone] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [backendConnected, setBackendConnected] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isOperating, setIsOperating] = useState(false);

  // Check backend connection
  const checkBackend = useCallback(async () => {
    try {
      await apiService.healthCheck();
      setBackendConnected(true);
      return true;
    } catch (error) {
      setBackendConnected(false);
      toast.error('Backend server is not running. Please start the C++ backend.');
      return false;
    }
  }, []);

  // Load all data with auto-refresh capability
  const loadData = useCallback(async (showNotification = false) => {
    setIsRefreshing(true);
    const isConnected = await checkBackend();
    if (!isConnected) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    try {
      // Fetch data in parallel for better performance
      const [statsData, zonesData, historyData] = await Promise.all([
        apiService.getStats(),
        apiService.getZones(),
        apiService.getHistory(),
      ]);

      setStats(statsData);
      setZones(zonesData);
      setHistory(historyData);

      // Set default selected zone if none selected
      if (!selectedZone && zonesData.length > 0) {
        setSelectedZone(zonesData[0].id);
      }

      if (showNotification) {
        toast.success('Data refreshed');
      }
    } catch (error) {
      console.error('Failed to load data:', error);
      if (showNotification) {
        toast.error('Failed to refresh data');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      setIsOperating(false);
    }
  }, [checkBackend, selectedZone]);

  // Initial load and auto-refresh setup
  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle allocate vehicle
  const handleAllocate = async (licensePlate: string, zoneId: number) => {
    setIsOperating(true);
    try {
      const result = await apiService.allocateVehicle(licensePlate, zoneId);
      if (result.success) {
        toast.success(result.message || 'Vehicle allocated successfully');
        await loadData(false);
      } else {
        toast.error(result.error || 'Failed to allocate vehicle');
        setIsOperating(false);
      }
    } catch (error) {
      toast.error('Failed to allocate vehicle');
      setIsOperating(false);
    }
  };

  // Handle release vehicle
  const handleRelease = async (licensePlate: string) => {
    setIsOperating(true);
    try {
      const result = await apiService.releaseVehicle(licensePlate);
      if (result.success) {
        toast.success(result.message || 'Vehicle released successfully');
        await loadData(false);
      } else {
        toast.error(result.error || 'Failed to release vehicle');
        setIsOperating(false);
      }
    } catch (error) {
      toast.error('Failed to release vehicle');
      setIsOperating(false);
    }
  };

  // Handle create zone
  const handleCreateZone = async (name: string, capacity: number) => {
    setIsOperating(true);
    try {
      const result = await apiService.createZone(name, capacity);
      if (result.success) {
        toast.success('Zone created successfully');
        await loadData(false);
      } else {
        toast.error(result.error || 'Failed to create zone');
        setIsOperating(false);
      }
    } catch (error) {
      toast.error('Failed to create zone');
      setIsOperating(false);
    }
  };

  // Handle delete zone
  const handleDeleteZone = async (zoneId: number) => {
    setIsOperating(true);
    try {
      const result = await apiService.deleteZone(zoneId);
      if (result.success) {
        toast.success('Zone deleted successfully');
        if (selectedZone === zoneId) {
          setSelectedZone(null);
        }
        await loadData(false);
      } else {
        toast.error(result.error || 'Failed to delete zone');
        setIsOperating(false);
      }
    } catch (error) {
      toast.error('Failed to delete zone');
      setIsOperating(false);
    }
  };

  // Handle manual refresh
  const handleManualRefresh = async () => {
    await loadData(true);
  };

  // Handle undo
  const handleUndo = async () => {
    setIsOperating(true);
    try {
      const result = await apiService.undo();
      if (result.success) {
        toast.success('Last action undone');
        await loadData(false);
      } else {
        toast.error(result.error || 'Nothing to undo');
        setIsOperating(false);
      }
    } catch (error) {
      toast.error('Failed to undo');
      setIsOperating(false);
    }
  };

  // Render content based on active tab
  const renderContent = () => {
    switch (activeTab) {
      case 'parking-map':
        return (
          <div className="space-y-6">
            <VehicleActions
              zones={zones}
              selectedZone={selectedZone}
              onZoneSelect={setSelectedZone}
              onAllocate={handleAllocate}
              onRelease={handleRelease}
            />
            <ParkingMap
              zones={zones}
              selectedZone={selectedZone}
              onZoneSelect={setSelectedZone}
            />
          </div>
        );
      case 'zone-manager':
        return (
          <ZoneManager
            zones={zones}
            onCreateZone={handleCreateZone}
            onDeleteZone={handleDeleteZone}
          />
        );
      case 'history':
        return <History history={history} onUndo={handleUndo} />;
      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-500"></div>
          <p className="text-muted-foreground">Connecting to backend...</p>
        </div>
        <Toaster position="top-right" theme="dark" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Toaster position="top-right" theme="dark" />
      
      <Header activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="container mx-auto px-4 py-6">
        {/* Stats Cards */}
        <div className="mb-8">
          <StatsCards stats={stats} />
        </div>

        {/* Connection Status */}
        {!backendConnected && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></div>
            <p className="text-sm text-red-400">
              Backend server is not running. Please start the C++ backend on port 8080.
            </p>
          </div>
        )}

        {/* Tab Content */}
        <div className="animate-fade-in">
          {renderContent()}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/50 mt-12">
        <div className="container mx-auto px-4 py-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="w-2 h-2 rounded-full bg-teal-500"></span>
              Smart Parking System
            </div>
            <div className="flex items-center gap-6 text-sm text-muted-foreground">
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-teal-500"></span>
                Available
              </span>
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500"></span>
                Occupied
              </span>
              <span>{stats.totalZones} Zones</span>
              <span>{history.length} Records</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
