#include <iostream>
#include <string>
#include <sstream>
#include "parking_system.hpp"
#include "simple_http.hpp"

using namespace parking;
using namespace simple_http;

// Parse JSON body (simple parser for our needs)
std::map<std::string, std::string> parse_json_body(const std::string& body) {
    std::map<std::string, std::string> result;
    
    size_t pos = 0;
    while (pos < body.length()) {
        // Find key
        size_t key_start = body.find('"', pos);
        if (key_start == std::string::npos) break;
        
        size_t key_end = body.find('"', key_start + 1);
        if (key_end == std::string::npos) break;
        
        std::string key = body.substr(key_start + 1, key_end - key_start - 1);
        
        // Find value
        size_t colon_pos = body.find(':', key_end);
        if (colon_pos == std::string::npos) break;
        
        size_t value_start = colon_pos + 1;
        while (value_start < body.length() && (body[value_start] == ' ' || body[value_start] == '\t')) {
            value_start++;
        }
        
        std::string value;
        if (value_start < body.length() && body[value_start] == '"') {
            // String value
            size_t value_end = body.find('"', value_start + 1);
            if (value_end != std::string::npos) {
                value = body.substr(value_start + 1, value_end - value_start - 1);
                pos = value_end + 1;
            } else {
                break;
            }
        } else {
            // Number or boolean value
            size_t value_end = body.find_first_of(",}", value_start);
            if (value_end != std::string::npos) {
                value = body.substr(value_start, value_end - value_start);
                // Trim whitespace
                value.erase(0, value.find_first_not_of(" \t"));
                value.erase(value.find_last_not_of(" \t") + 1);
                pos = value_end;
            } else {
                break;
            }
        }
        
        result[key] = value;
    }
    
    return result;
}

// Extract ID from path like /api/zones/123
int extract_id_from_path(const std::string& path, const std::string& prefix) {
    if (path.find(prefix) == 0) {
        std::string id_str = path.substr(prefix.length());
        // Remove any trailing slash or query params
        size_t end_pos = id_str.find_first_of("/?");
        if (end_pos != std::string::npos) {
            id_str = id_str.substr(0, end_pos);
        }
        try {
            return std::stoi(id_str);
        } catch (...) {
            return -1;
        }
    }
    return -1;
}

int main() {
    Server server(8080);
    auto& parkingSystem = ParkingSystem::getInstance();
    
    // Add some sample data for testing
    parkingSystem.createZone("VIP Cars", 20);
    parkingSystem.createZone("General", 50);
    parkingSystem.createZone("Motorcycles", 30);
    
    std::cout << "Smart Parking System Backend starting on port 8080..." << std::endl;
    std::cout << "Sample zones created: VIP Cars (20), General (50), Motorcycles (30)" << std::endl;
    
    // Health check
    server.route("GET", "/api/health", [](const Request& req) {
        Response res;
        res.set_json("{\"status\":\"ok\"}");
        return res;
    });
    
    // Get statistics
    server.route("GET", "/api/stats", [&parkingSystem](const Request& req) {
        Response res;
        res.set_json(parkingSystem.getStatsJson());
        return res;
    });
    
    // Get all zones
    server.route("GET", "/api/zones", [&parkingSystem](const Request& req) {
        Response res;
        res.set_json(parkingSystem.getZonesJson());
        return res;
    });
    
    // Create zone
    server.route("POST", "/api/zones", [&parkingSystem](const Request& req) {
        Response res;
        auto params = parse_json_body(req.body);
        
        std::string name = params["name"];
        int capacity = std::stoi(params["capacity"]);
        
        if (name.empty() || capacity <= 0) {
            res.status_code = 400;
            res.set_json("{\"success\":false,\"error\":\"Invalid name or capacity\"}");
            return res;
        }
        
        int zoneId = parkingSystem.createZone(name, capacity);
        res.set_json("{\"success\":true,\"zoneId\":" + std::to_string(zoneId) + "}");
        return res;
    });
    
    // Get active records
    server.route("GET", "/api/records", [&parkingSystem](const Request& req) {
        Response res;
        res.set_json(parkingSystem.getRecordsJson());
        return res;
    });
    
    // Get history
    server.route("GET", "/api/history", [&parkingSystem](const Request& req) {
        Response res;
        res.set_json(parkingSystem.getHistoryJson());
        return res;
    });
    
    // Allocate vehicle
    server.route("POST", "/api/allocate", [&parkingSystem](const Request& req) {
        Response res;
        auto params = parse_json_body(req.body);
        
        std::string licensePlate = params["licensePlate"];
        int zoneId = std::stoi(params["zoneId"]);
        
        if (licensePlate.empty()) {
            res.status_code = 400;
            res.set_json("{\"success\":false,\"error\":\"License plate required\"}");
            return res;
        }
        
        auto [success, message] = parkingSystem.allocateVehicle(licensePlate, zoneId);
        
        if (success) {
            res.set_json("{\"success\":true,\"message\":\"" + message + "\"}");
        } else {
            res.set_json("{\"success\":false,\"error\":\"" + message + "\"}");
        }
        return res;
    });
    
    // Release vehicle
    server.route("POST", "/api/release", [&parkingSystem](const Request& req) {
        Response res;
        auto params = parse_json_body(req.body);
        
        std::string licensePlate = params["licensePlate"];
        
        if (licensePlate.empty()) {
            res.status_code = 400;
            res.set_json("{\"success\":false,\"error\":\"License plate required\"}");
            return res;
        }
        
        auto [success, message] = parkingSystem.releaseVehicle(licensePlate);
        
        if (success) {
            res.set_json("{\"success\":true,\"message\":\"" + message + "\"}");
        } else {
            res.set_json("{\"success\":false,\"error\":\"" + message + "\"}");
        }
        return res;
    });
    
    // Undo last action
    server.route("POST", "/api/undo", [&parkingSystem](const Request& req) {
        Response res;
        bool success = parkingSystem.undoLastAction();
        if (success) {
            res.set_json("{\"success\":true}");
        } else {
            res.set_json("{\"success\":false,\"error\":\"Nothing to undo\"}");
        }
        return res;
    });
    
    // Dynamic routes - handle with a catch-all that checks path patterns
    server.route("GET", "/api/zones/", [&parkingSystem](const Request& req) {
        Response res;
        int zoneId = extract_id_from_path(req.path, "/api/zones/");
        if (zoneId >= 0) {
            res.set_json(parkingSystem.getZoneDetailJson(zoneId));
        } else {
            res.status_code = 404;
            res.set_json("{\"error\":\"Zone not found\"}");
        }
        return res;
    });
    
    server.route("DELETE", "/api/zones/", [&parkingSystem](const Request& req) {
        Response res;
        int zoneId = extract_id_from_path(req.path, "/api/zones/");
        if (zoneId >= 0) {
            bool success = parkingSystem.deleteZone(zoneId);
            if (success) {
                res.set_json("{\"success\":true}");
            } else {
                res.set_json("{\"success\":false,\"error\":\"Cannot delete zone\"}");
            }
        } else {
            res.status_code = 404;
            res.set_json("{\"error\":\"Zone not found\"}");
        }
        return res;
    });
    
    server.route("GET", "/api/find/", [&parkingSystem](const Request& req) {
        Response res;
        std::string licensePlate = req.path.substr(10); // Remove "/api/find/"
        // URL decode spaces
        size_t pos = 0;
        while ((pos = licensePlate.find("%20", pos)) != std::string::npos) {
            licensePlate.replace(pos, 3, " ");
        }
        
        auto slot = parkingSystem.findVehicle(licensePlate);
        
        if (slot) {
            auto zone = parkingSystem.getZone(slot->zoneId);
            std::string zoneName = zone ? zone->name : "Unknown";
            res.set_json("{\"found\":true,\"zone\":\"" + zoneName + "\",\"slot\":\"" + slot->slotNumber + "\"}");
        } else {
            res.set_json("{\"found\":false}");
        }
        return res;
    });
    
    // Start server
    try {
        server.start();
    } catch (const std::exception& e) {
        std::cerr << "Server error: " << e.what() << std::endl;
        return 1;
    }
    
    return 0;
}
