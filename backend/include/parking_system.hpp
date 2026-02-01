#pragma once

#include <string>
#include <vector>
#include <map>
#include <mutex>
#include <chrono>
#include <memory>

namespace parking {

// Forward declarations
struct ParkingSlot;
struct ParkingZone;
struct VehicleRecord;
struct ParkingSystem;

// Enums
enum class SlotStatus {
    AVAILABLE,
    OCCUPIED
};

enum class RecordStatus {
    ACTIVE,
    COMPLETED
};

// Structs
struct ParkingSlot {
    int id;
    int zoneId;
    std::string slotNumber;
    SlotStatus status;
    std::string occupiedBy;  // license plate
    std::chrono::system_clock::time_point occupiedAt;
    
    ParkingSlot(int id, int zoneId, const std::string& slotNumber)
        : id(id), zoneId(zoneId), slotNumber(slotNumber), 
          status(SlotStatus::AVAILABLE) {}
};

struct ParkingZone {
    int id;
    std::string name;
    int capacity;
    std::vector<std::shared_ptr<ParkingSlot>> slots;
    
    ParkingZone(int id, const std::string& name, int capacity)
        : id(id), name(name), capacity(capacity) {}
    
    int getOccupiedCount() const;
    int getAvailableCount() const;
    double getOccupancyRate() const;
};

struct VehicleRecord {
    int id;
    std::string licensePlate;
    int zoneId;
    int slotId;
    std::chrono::system_clock::time_point entryTime;
    std::chrono::system_clock::time_point exitTime;
    RecordStatus status;
    
    VehicleRecord(int id, const std::string& licensePlate, int zoneId, int slotId)
        : id(id), licensePlate(licensePlate), zoneId(zoneId), slotId(slotId),
          status(RecordStatus::ACTIVE) {}
};

// Main Parking System class
class ParkingSystem {
public:
    static ParkingSystem& getInstance();
    
    // Zone management
    int createZone(const std::string& name, int capacity);
    bool deleteZone(int zoneId);
    std::vector<std::shared_ptr<ParkingZone>> getAllZones() const;
    std::shared_ptr<ParkingZone> getZone(int zoneId) const;
    
    // Vehicle operations
    std::pair<bool, std::string> allocateVehicle(const std::string& licensePlate, int zoneId);
    std::pair<bool, std::string> releaseVehicle(const std::string& licensePlate);
    std::shared_ptr<ParkingSlot> findVehicle(const std::string& licensePlate) const;
    
    // Statistics
    int getTotalZones() const;
    int getTotalSlots() const;
    int getOccupiedSlots() const;
    int getAvailableSlots() const;
    int getActiveVehicles() const;
    int getCompletedRecords() const;
    
    // History/Records
    std::vector<std::shared_ptr<VehicleRecord>> getAllRecords() const;
    std::vector<std::shared_ptr<VehicleRecord>> getActiveRecords() const;
    std::shared_ptr<VehicleRecord> getRecord(int recordId) const;
    bool undoLastAction();
    
    // JSON serialization helpers
    std::string getStatsJson() const;
    std::string getZonesJson() const;
    std::string getZoneDetailJson(int zoneId) const;
    std::string getRecordsJson() const;
    std::string getHistoryJson() const;

private:
    ParkingSystem() = default;
    ~ParkingSystem() = default;
    ParkingSystem(const ParkingSystem&) = delete;
    ParkingSystem& operator=(const ParkingSystem&) = delete;
    
    mutable std::mutex mutex_;
    std::map<int, std::shared_ptr<ParkingZone>> zones_;
    std::map<int, std::shared_ptr<VehicleRecord>> records_;
    std::map<std::string, std::shared_ptr<ParkingSlot>> vehicleMap_;
    
    int nextZoneId_ = 1;
    int nextSlotId_ = 1;
    int nextRecordId_ = 1;
    
    std::vector<std::string> actionHistory_;  // For undo functionality
};

} // namespace parking
