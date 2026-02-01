#include "parking_system.hpp"
#include <algorithm>
#include <sstream>
#include <iomanip>

namespace parking {

// ParkingZone implementation
int ParkingZone::getOccupiedCount() const {
    int count = 0;
    for (const auto& slot : slots) {
        if (slot->status == SlotStatus::OCCUPIED) {
            count++;
        }
    }
    return count;
}

int ParkingZone::getAvailableCount() const {
    return capacity - getOccupiedCount();
}

double ParkingZone::getOccupancyRate() const {
    if (capacity == 0) return 0.0;
    return (static_cast<double>(getOccupiedCount()) / capacity) * 100.0;
}

// Singleton instance
ParkingSystem& ParkingSystem::getInstance() {
    static ParkingSystem instance;
    return instance;
}

// Zone management
int ParkingSystem::createZone(const std::string& name, int capacity) {
    std::lock_guard<std::mutex> lock(mutex_);
    
    int zoneId = nextZoneId_++;
    auto zone = std::make_shared<ParkingZone>(zoneId, name, capacity);
    
    // Create slots for the zone
    for (int i = 0; i < capacity; i++) {
        std::string slotNumber = name + "-" + std::to_string(i + 1);
        auto slot = std::make_shared<ParkingSlot>(nextSlotId_++, zoneId, slotNumber);
        zone->slots.push_back(slot);
    }
    
    zones_[zoneId] = zone;
    
    // Record action for undo
    actionHistory_.push_back("CREATE_ZONE:" + std::to_string(zoneId));
    
    return zoneId;
}

bool ParkingSystem::deleteZone(int zoneId) {
    std::lock_guard<std::mutex> lock(mutex_);
    
    auto it = zones_.find(zoneId);
    if (it == zones_.end()) {
        return false;
    }
    
    // Check if any slot is occupied
    for (const auto& slot : it->second->slots) {
        if (slot->status == SlotStatus::OCCUPIED) {
            return false;  // Cannot delete zone with occupied slots
        }
    }
    
    zones_.erase(it);
    return true;
}

std::vector<std::shared_ptr<ParkingZone>> ParkingSystem::getAllZones() const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    std::vector<std::shared_ptr<ParkingZone>> result;
    for (const auto& [id, zone] : zones_) {
        result.push_back(zone);
    }
    return result;
}

std::shared_ptr<ParkingZone> ParkingSystem::getZone(int zoneId) const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    auto it = zones_.find(zoneId);
    if (it != zones_.end()) {
        return it->second;
    }
    return nullptr;
}

// Vehicle operations
std::pair<bool, std::string> ParkingSystem::allocateVehicle(const std::string& licensePlate, int zoneId) {
    std::lock_guard<std::mutex> lock(mutex_);
    
    // Check if vehicle already parked
    if (vehicleMap_.find(licensePlate) != vehicleMap_.end()) {
        return {false, "Vehicle already parked"};
    }
    
    // Find zone
    auto zoneIt = zones_.find(zoneId);
    if (zoneIt == zones_.end()) {
        return {false, "Zone not found"};
    }
    
    // Find available slot
    auto& zone = zoneIt->second;
    for (auto& slot : zone->slots) {
        if (slot->status == SlotStatus::AVAILABLE) {
            // Allocate slot
            slot->status = SlotStatus::OCCUPIED;
            slot->occupiedBy = licensePlate;
            slot->occupiedAt = std::chrono::system_clock::now();
            
            // Create record
            int recordId = nextRecordId_++;
            auto record = std::make_shared<VehicleRecord>(recordId, licensePlate, zoneId, slot->id);
            record->entryTime = slot->occupiedAt;
            records_[recordId] = record;
            
            // Map vehicle to slot
            vehicleMap_[licensePlate] = slot;
            
            // Record action for undo
            actionHistory_.push_back("ALLOCATE:" + std::to_string(recordId));
            
            return {true, "Vehicle allocated to " + slot->slotNumber};
        }
    }
    
    return {false, "No available slots in this zone"};
}

std::pair<bool, std::string> ParkingSystem::releaseVehicle(const std::string& licensePlate) {
    std::lock_guard<std::mutex> lock(mutex_);
    
    // Find vehicle
    auto it = vehicleMap_.find(licensePlate);
    if (it == vehicleMap_.end()) {
        return {false, "Vehicle not found in parking"};
    }
    
    auto slot = it->second;
    
    // Find and update record
    for (auto& [id, record] : records_) {
        if (record->licensePlate == licensePlate && record->status == RecordStatus::ACTIVE) {
            record->status = RecordStatus::COMPLETED;
            record->exitTime = std::chrono::system_clock::now();
            break;
        }
    }
    
    // Free slot
    slot->status = SlotStatus::AVAILABLE;
    slot->occupiedBy.clear();
    
    // Remove from vehicle map
    vehicleMap_.erase(it);
    
    return {true, "Vehicle released successfully"};
}

std::shared_ptr<ParkingSlot> ParkingSystem::findVehicle(const std::string& licensePlate) const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    auto it = vehicleMap_.find(licensePlate);
    if (it != vehicleMap_.end()) {
        return it->second;
    }
    return nullptr;
}

// Statistics
int ParkingSystem::getTotalZones() const {
    std::lock_guard<std::mutex> lock(mutex_);
    return static_cast<int>(zones_.size());
}

int ParkingSystem::getTotalSlots() const {
    std::lock_guard<std::mutex> lock(mutex_);
    int total = 0;
    for (const auto& [id, zone] : zones_) {
        total += zone->capacity;
    }
    return total;
}

int ParkingSystem::getOccupiedSlots() const {
    std::lock_guard<std::mutex> lock(mutex_);
    int occupied = 0;
    for (const auto& [id, zone] : zones_) {
        occupied += zone->getOccupiedCount();
    }
    return occupied;
}

int ParkingSystem::getAvailableSlots() const {
    return getTotalSlots() - getOccupiedSlots();
}

int ParkingSystem::getActiveVehicles() const {
    std::lock_guard<std::mutex> lock(mutex_);
    return static_cast<int>(vehicleMap_.size());
}

int ParkingSystem::getCompletedRecords() const {
    std::lock_guard<std::mutex> lock(mutex_);
    int count = 0;
    for (const auto& [id, record] : records_) {
        if (record->status == RecordStatus::COMPLETED) {
            count++;
        }
    }
    return count;
}

// History/Records
std::vector<std::shared_ptr<VehicleRecord>> ParkingSystem::getAllRecords() const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    std::vector<std::shared_ptr<VehicleRecord>> result;
    for (const auto& [id, record] : records_) {
        result.push_back(record);
    }
    return result;
}

std::vector<std::shared_ptr<VehicleRecord>> ParkingSystem::getActiveRecords() const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    std::vector<std::shared_ptr<VehicleRecord>> result;
    for (const auto& [id, record] : records_) {
        if (record->status == RecordStatus::ACTIVE) {
            result.push_back(record);
        }
    }
    return result;
}

std::shared_ptr<VehicleRecord> ParkingSystem::getRecord(int recordId) const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    auto it = records_.find(recordId);
    if (it != records_.end()) {
        return it->second;
    }
    return nullptr;
}

bool ParkingSystem::undoLastAction() {
    std::lock_guard<std::mutex> lock(mutex_);
    
    if (actionHistory_.empty()) {
        return false;
    }
    
    std::string action = actionHistory_.back();
    actionHistory_.pop_back();
    
    // Parse action
    size_t pos = action.find(':');
    if (pos == std::string::npos) {
        return false;
    }
    
    std::string actionType = action.substr(0, pos);
    int id = std::stoi(action.substr(pos + 1));
    
    if (actionType == "ALLOCATE") {
        // Undo vehicle allocation
        auto recordIt = records_.find(id);
        if (recordIt != records_.end()) {
            auto record = recordIt->second;
            
            // Find and free slot
            auto zoneIt = zones_.find(record->zoneId);
            if (zoneIt != zones_.end()) {
                for (auto& slot : zoneIt->second->slots) {
                    if (slot->id == record->slotId) {
                        slot->status = SlotStatus::AVAILABLE;
                        slot->occupiedBy.clear();
                        break;
                    }
                }
            }
            
            // Remove from vehicle map
            vehicleMap_.erase(record->licensePlate);
            
            // Remove record
            records_.erase(recordIt);
            
            return true;
        }
    } else if (actionType == "CREATE_ZONE") {
        // Undo zone creation
        auto zoneIt = zones_.find(id);
        if (zoneIt != zones_.end()) {
            // Check if any slot is occupied
            for (const auto& slot : zoneIt->second->slots) {
                if (slot->status == SlotStatus::OCCUPIED) {
                    return false;  // Cannot undo if slots are occupied
                }
            }
            zones_.erase(zoneIt);
            return true;
        }
    }
    
    return false;
}

// Helper function to format time
std::string formatTime(const std::chrono::system_clock::time_point& time) {
    auto time_t = std::chrono::system_clock::to_time_t(time);
    std::stringstream ss;
    ss << std::put_time(std::localtime(&time_t), "%Y-%m-%d %H:%M:%S");
    return ss.str();
}

// JSON serialization
std::string ParkingSystem::getStatsJson() const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    std::stringstream json;
    json << "{";
    json << "\"totalZones\":" << zones_.size() << ",";
    json << "\"totalSlots\":" << getTotalSlots() << ",";
    json << "\"occupied\":" << getOccupiedSlots() << ",";
    json << "\"available\":" << getAvailableSlots() << ",";
    json << "\"activeVehicles\":" << vehicleMap_.size() << ",";
    json << "\"completed\":" << getCompletedRecords();
    json << "}";
    
    return json.str();
}

std::string ParkingSystem::getZonesJson() const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    std::stringstream json;
    json << "[";
    
    bool first = true;
    for (const auto& [id, zone] : zones_) {
        if (!first) json << ",";
        first = false;
        
        json << "{";
        json << "\"id\":" << zone->id << ",";
        json << "\"name\":\"" << zone->name << "\",";
        json << "\"capacity\":" << zone->capacity << ",";
        json << "\"occupied\":" << zone->getOccupiedCount() << ",";
        json << "\"available\":" << zone->getAvailableCount() << ",";
        json << "\"occupancyRate\":" << std::fixed << std::setprecision(1) << zone->getOccupancyRate();
        json << "}";
    }
    
    json << "]";
    return json.str();
}

std::string ParkingSystem::getZoneDetailJson(int zoneId) const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    auto it = zones_.find(zoneId);
    if (it == zones_.end()) {
        return "{}";
    }
    
    auto& zone = it->second;
    std::stringstream json;
    json << "{";
    json << "\"id\":" << zone->id << ",";
    json << "\"name\":\"" << zone->name << "\",";
    json << "\"capacity\":" << zone->capacity << ",";
    json << "\"occupied\":" << zone->getOccupiedCount() << ",";
    json << "\"available\":" << zone->getAvailableCount() << ",";
    json << "\"occupancyRate\":" << std::fixed << std::setprecision(1) << zone->getOccupancyRate() << ",";
    json << "\"slots\":[";
    
    bool first = true;
    for (const auto& slot : zone->slots) {
        if (!first) json << ",";
        first = false;
        
        json << "{";
        json << "\"id\":" << slot->id << ",";
        json << "\"slotNumber\":\"" << slot->slotNumber << "\",";
        json << "\"status\":\"" << (slot->status == SlotStatus::AVAILABLE ? "available" : "occupied") << "\",";
        json << "\"occupiedBy\":\"" << slot->occupiedBy << "\"";
        json << "}";
    }
    
    json << "]}";
    return json.str();
}

std::string ParkingSystem::getRecordsJson() const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    std::stringstream json;
    json << "[";
    
    bool first = true;
    for (const auto& [id, record] : records_) {
        if (!first) json << ",";
        first = false;
        
        json << "{";
        json << "\"id\":" << record->id << ",";
        json << "\"licensePlate\":\"" << record->licensePlate << "\",";
        json << "\"zoneId\":" << record->zoneId << ",";
        json << "\"slotId\":" << record->slotId << ",";
        json << "\"entryTime\":\"" << formatTime(record->entryTime) << "\",";
        json << "\"status\":\"" << (record->status == RecordStatus::ACTIVE ? "active" : "completed") << "\"";
        if (record->status == RecordStatus::COMPLETED) {
            json << ",\"exitTime\":\"" << formatTime(record->exitTime) << "\"";
        }
        json << "}";
    }
    
    json << "]";
    return json.str();
}

std::string ParkingSystem::getHistoryJson() const {
    std::lock_guard<std::mutex> lock(mutex_);
    
    std::stringstream json;
    json << "[";
    
    bool first = true;
    for (auto it = records_.rbegin(); it != records_.rend(); ++it) {
        const auto& record = it->second;
        if (!first) json << ",";
        first = false;
        
        // Get zone name
        std::string zoneName = "Unknown";
        auto zoneIt = zones_.find(record->zoneId);
        if (zoneIt != zones_.end()) {
            zoneName = zoneIt->second->name;
        }
        
        json << "{";
        json << "\"id\":" << record->id << ",";
        json << "\"licensePlate\":\"" << record->licensePlate << "\",";
        json << "\"zoneName\":\"" << zoneName << "\",";
        json << "\"entryTime\":\"" << formatTime(record->entryTime) << "\",";
        json << "\"status\":\"" << (record->status == RecordStatus::ACTIVE ? "active" : "completed") << "\"";
        if (record->status == RecordStatus::COMPLETED) {
            json << ",\"exitTime\":\"" << formatTime(record->exitTime) << "\"";
        }
        json << "}";
    }
    
    json << "]";
    return json.str();
}

} // namespace parking
