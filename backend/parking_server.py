#!/usr/bin/env python3
"""
Smart Parking System - Python Backend (Reference Implementation)
This is a Python reference implementation that mirrors the C++ backend API.
For production, use the C++ backend for better performance.
"""

import json
import time
import threading
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from datetime import datetime

# In-memory storage (mirrors C++ ParkingSystem)
zones = {}
records = {}
vehicle_map = {}
next_zone_id = 1
next_slot_id = 1
next_record_id = 1
action_history = []
lock = threading.Lock()

# Initialize with sample data
def init_sample_data():
    global next_zone_id
    create_zone("VIP Cars", 20)
    create_zone("General", 50)
    create_zone("Motorcycles", 30)
    print("Sample zones created: VIP Cars (20), General (50), Motorcycles (30)")

def create_zone(name, capacity):
    global next_zone_id, next_slot_id
    with lock:
        zone_id = next_zone_id
        next_zone_id += 1
        
        slots = []
        for i in range(capacity):
            slot_number = f"{name}-{i+1}"
            slots.append({
                "id": next_slot_id,
                "slotNumber": slot_number,
                "status": "available",
                "occupiedBy": ""
            })
            next_slot_id += 1
        
        zones[zone_id] = {
            "id": zone_id,
            "name": name,
            "capacity": capacity,
            "slots": slots
        }
        
        action_history.append(f"CREATE_ZONE:{zone_id}")
        return zone_id

def delete_zone(zone_id):
    with lock:
        if zone_id not in zones:
            return False
        
        # Check if any slot is occupied
        for slot in zones[zone_id]["slots"]:
            if slot["status"] == "occupied":
                return False
        
        del zones[zone_id]
        return True

def get_zone_stats(zone):
    occupied = sum(1 for s in zone["slots"] if s["status"] == "occupied")
    return {
        "id": zone["id"],
        "name": zone["name"],
        "capacity": zone["capacity"],
        "occupied": occupied,
        "available": zone["capacity"] - occupied,
        "occupancyRate": (occupied / zone["capacity"] * 100) if zone["capacity"] > 0 else 0
    }

def allocate_vehicle(license_plate, zone_id):
    global next_record_id
    with lock:
        # Check if vehicle already parked
        if license_plate in vehicle_map:
            return False, "Vehicle already parked"
        
        if zone_id not in zones:
            return False, "Zone not found"
        
        zone = zones[zone_id]
        for slot in zone["slots"]:
            if slot["status"] == "available":
                slot["status"] = "occupied"
                slot["occupiedBy"] = license_plate
                
                record_id = next_record_id
                next_record_id += 1
                
                records[record_id] = {
                    "id": record_id,
                    "licensePlate": license_plate,
                    "zoneId": zone_id,
                    "slotId": slot["id"],
                    "entryTime": datetime.now().isoformat(),
                    "status": "active"
                }
                
                vehicle_map[license_plate] = slot
                action_history.append(f"ALLOCATE:{record_id}")
                
                return True, f"Vehicle allocated to {slot['slotNumber']}"
        
        return False, "No available slots in this zone"

def release_vehicle(license_plate):
    with lock:
        if license_plate not in vehicle_map:
            return False, "Vehicle not found in parking"
        
        slot = vehicle_map[license_plate]
        
        # Find and update record
        for record in records.values():
            if record["licensePlate"] == license_plate and record["status"] == "active":
                record["status"] = "completed"
                record["exitTime"] = datetime.now().isoformat()
                break
        
        slot["status"] = "available"
        slot["occupiedBy"] = ""
        
        del vehicle_map[license_plate]
        
        return True, "Vehicle released successfully"

def get_stats():
    with lock:
        total_slots = sum(z["capacity"] for z in zones.values())
        occupied = sum(1 for z in zones.values() for s in z["slots"] if s["status"] == "occupied")
        completed = sum(1 for r in records.values() if r["status"] == "completed")
        
        return {
            "totalZones": len(zones),
            "totalSlots": total_slots,
            "occupied": occupied,
            "available": total_slots - occupied,
            "activeVehicles": len(vehicle_map),
            "completed": completed
        }

def undo_last_action():
    with lock:
        if not action_history:
            return False
        
        action = action_history.pop()
        action_type, action_id = action.split(":")
        action_id = int(action_id)
        
        if action_type == "ALLOCATE":
            if action_id in records:
                record = records[action_id]
                license_plate = record["licensePlate"]
                
                # Find and free slot
                if record["zoneId"] in zones:
                    for slot in zones[record["zoneId"]]["slots"]:
                        if slot["id"] == record["slotId"]:
                            slot["status"] = "available"
                            slot["occupiedBy"] = ""
                            break
                
                if license_plate in vehicle_map:
                    del vehicle_map[license_plate]
                
                del records[action_id]
                return True
        
        elif action_type == "CREATE_ZONE":
            if action_id in zones:
                # Check if any slot is occupied
                for slot in zones[action_id]["slots"]:
                    if slot["status"] == "occupied":
                        return False
                del zones[action_id]
                return True
        
        return False

class RequestHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Suppress default logging
        pass
    
    def send_json_response(self, data, status=200):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())
    
    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
    
    def do_GET(self):
        parsed_path = urlparse(self.path)
        path = parsed_path.path
        
        if path == "/api/health":
            self.send_json_response({"status": "ok"})
        
        elif path == "/api/stats":
            self.send_json_response(get_stats())
        
        elif path == "/api/zones":
            self.send_json_response([get_zone_stats(z) for z in zones.values()])
        
        elif path.startswith("/api/zones/"):
            try:
                zone_id = int(path.split("/")[-1])
                if zone_id in zones:
                    zone = zones[zone_id]
                    result = get_zone_stats(zone)
                    result["slots"] = zone["slots"]
                    self.send_json_response(result)
                else:
                    self.send_json_response({"error": "Zone not found"}, 404)
            except:
                self.send_json_response({"error": "Invalid zone ID"}, 400)
        
        elif path == "/api/records":
            self.send_json_response(list(records.values()))
        
        elif path == "/api/history":
            history = []
            for record in sorted(records.values(), key=lambda x: x["id"], reverse=True):
                zone_name = zones.get(record["zoneId"], {}).get("name", "Unknown")
                history.append({
                    "id": record["id"],
                    "licensePlate": record["licensePlate"],
                    "zoneName": zone_name,
                    "entryTime": record["entryTime"],
                    "exitTime": record.get("exitTime"),
                    "status": record["status"]
                })
            self.send_json_response(history)
        
        elif path.startswith("/api/find/"):
            license_plate = path.split("/")[-1]
            if license_plate in vehicle_map:
                slot = vehicle_map[license_plate]
                zone_id = None
                for z in zones.values():
                    for s in z["slots"]:
                        if s["id"] == slot["id"]:
                            zone_id = z["id"]
                            break
                    if zone_id:
                        break
                zone_name = zones.get(zone_id, {}).get("name", "Unknown")
                self.send_json_response({"found": True, "zone": zone_name, "slot": slot["slotNumber"]})
            else:
                self.send_json_response({"found": False})
        
        else:
            self.send_json_response({"error": "Not found"}, 404)
    
    def do_POST(self):
        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length).decode() if content_length > 0 else "{}"
        
        try:
            data = json.loads(body)
        except:
            data = {}
        
        path = urlparse(self.path).path
        
        if path == "/api/zones":
            name = data.get("name", "").strip()
            capacity = data.get("capacity", 0)
            if name and capacity > 0:
                zone_id = create_zone(name, capacity)
                self.send_json_response({"success": True, "zoneId": zone_id})
            else:
                self.send_json_response({"success": False, "error": "Invalid name or capacity"}, 400)
        
        elif path == "/api/allocate":
            license_plate = data.get("licensePlate", "").strip().upper()
            zone_id = data.get("zoneId", 0)
            if license_plate:
                success, message = allocate_vehicle(license_plate, zone_id)
                if success:
                    self.send_json_response({"success": True, "message": message})
                else:
                    self.send_json_response({"success": False, "error": message}, 400)
            else:
                self.send_json_response({"success": False, "error": "License plate required"}, 400)
        
        elif path == "/api/release":
            license_plate = data.get("licensePlate", "").strip().upper()
            if license_plate:
                success, message = release_vehicle(license_plate)
                if success:
                    self.send_json_response({"success": True, "message": message})
                else:
                    self.send_json_response({"success": False, "error": message}, 400)
            else:
                self.send_json_response({"success": False, "error": "License plate required"}, 400)
        
        elif path == "/api/undo":
            if undo_last_action():
                self.send_json_response({"success": True})
            else:
                self.send_json_response({"success": False, "error": "Nothing to undo"}, 400)
        
        else:
            self.send_json_response({"error": "Not found"}, 404)
    
    def do_DELETE(self):
        path = urlparse(self.path).path
        
        if path.startswith("/api/zones/"):
            try:
                zone_id = int(path.split("/")[-1])
                if delete_zone(zone_id):
                    self.send_json_response({"success": True})
                else:
                    self.send_json_response({"success": False, "error": "Cannot delete zone"}, 400)
            except:
                self.send_json_response({"error": "Invalid zone ID"}, 400)
        else:
            self.send_json_response({"error": "Not found"}, 404)

def run_server(port=8081):
    init_sample_data()
    server = HTTPServer(("", port), RequestHandler)
    print(f"Smart Parking System Backend starting on port {port}...")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.shutdown()

if __name__ == "__main__":
    run_server()
