# Detailed Technical Issues - UI to Backend Communication

## Issue #1: Port Configuration Mismatch

### Current State
```
Frontend connects to: http://localhost:8081/api
Backend listens on:  8080
```

### Backend Code
```cpp
// backend/src/main.cpp, line 76
int main() {
    Server server(8080);  // ❌ Running on port 8080
    // ...
}
```

### Frontend Code
```typescript
// app/src/services/api.ts, line 8
const API_BASE_URL = 'http://localhost:8081/api';  // ❌ Trying 8081
```

### Error in Browser
```
Failed to fetch: Connection refused to localhost:8081
CORS error: No response from localhost:8081
```

### Solution
Change one of the following:
- **Option A:** Update frontend to use port 8080
- **Option B:** Change backend to port 8081

**Recommended:** Update backend to 8081 (more common for dev environments)

---

## Issue #2: No CORS Headers

### Current State
Backend sends responses WITHOUT CORS headers

### What Frontend Receives
```
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 123
(NO CORS Headers)

{"status":"ok"}
```

### What Browser Expects
```
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 123
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type

{"status":"ok"}
```

### Browser Error
```
Cross-Origin Request Blocked: The Same Origin Policy disallows reading 
the remote resource. (Reason: CORS header 'Access-Control-Allow-Origin' missing)
```

### Missing Code in Backend
```cpp
// In simple_http.hpp Response class - add:
void add_cors_headers() {
    add_header("Access-Control-Allow-Origin", "*");
    add_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    add_header("Access-Control-Allow-Headers", "Content-Type");
}
```

---

## Issue #3: No OPTIONS Preflight Handling

### What Happens
1. Frontend makes a POST request to `/api/allocate`
2. Browser FIRST sends an OPTIONS request (preflight)
3. Backend has no route for OPTIONS
4. Browser blocks the actual POST request

### Current Routes in Backend
```cpp
server.route("GET", "/api/health", [...]);
server.route("GET", "/api/stats", [...]);
server.route("POST", "/api/allocate", [...]);  // This is never reached!
// ...
// NO OPTIONS handler!
```

### What Browser Sends
```
OPTIONS /api/allocate HTTP/1.1
Host: localhost:8080
Access-Control-Request-Method: POST
Access-Control-Request-Headers: content-type
Origin: http://localhost:5173
```

### Backend Should Reply
```
HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:5173
Access-Control-Allow-Methods: POST, GET, DELETE, OPTIONS
Access-Control-Allow-Headers: content-type
Access-Control-Max-Age: 3600
```

### Missing Code
```cpp
// Add this to backend main.cpp:
server.route("OPTIONS", "*", [](const Request& req) {
    Response res;
    res.status_code = 200;
    res.add_header("Access-Control-Allow-Origin", "*");
    res.add_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.add_header("Access-Control-Allow-Headers", "Content-Type");
    res.add_header("Access-Control-Max-Age", "3600");
    return res;
});
```

---

## Issue #4: Response Format Inconsistency

### What Frontend Expects
```typescript
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Usage:
const stats = await apiService.getStats(); // Expects: ParkingStats object
const records = await apiService.getRecords(); // Expects: VehicleRecord[]
```

### What Backend Sends - GOOD ✅
```cpp
// /api/allocate endpoint - CORRECT format
res.set_json("{\"success\":true,\"message\":\"Vehicle allocated to VIP-1\"}");
```

### What Backend Sends - INCONSISTENT ❌
```cpp
// /api/stats endpoint - RETURNS RAW OBJECT
server.route("GET", "/api/stats", [&parkingSystem](const Request& req) {
    Response res;
    res.set_json(parkingSystem.getStatsJson());  // Returns raw JSON!
    return res;
});

// Actual response from backend:
{"totalZones":3,"totalSlots":100,"occupied":5,"available":95,...}

// But frontend tries to parse it as:
{ success: true, data: { totalZones: 3, ... } }
```

### Frontend Code That Breaks
```typescript
async getStats(): Promise<ParkingStats> {
    return this.fetch('/stats');
    // Expects: { totalZones, totalSlots, ... }
    // Actually gets: { totalZones, totalSlots, ... } - WORKS BY ACCIDENT
    // But error handling breaks!
}

async getZones(): Promise<ParkingZone[]> {
    return this.fetch('/zones');
    // Same issue
}
```

### Problem Scenario
```typescript
// Frontend tries to catch errors:
async getStats() {
    const response = await fetch(url);
    if (!response.ok) {  // ✅ This works
        throw new Error(`API error: ${response.status}`);
    }
    return response.json();  // Returns raw data
}

// But when backend returns error:
res.status_code = 400;
res.set_json("{\"success\":false,\"error\":\"Invalid data\"}");

// Frontend will throw error (status_code is 400)
// But it expects: { success: false, error: "..." }
```

### Correct Implementation
```cpp
// Backend should wrap ALL responses:
server.route("GET", "/api/stats", [&parkingSystem](const Request& req) {
    Response res;
    std::string statsJson = parkingSystem.getStatsJson();
    res.set_json("{\"success\":true,\"data\":" + statsJson + "}");
    return res;
});

// Returns: {"success":true,"data":{"totalZones":3,...}}
```

---

## Issue #5: Dynamic Route Pattern Matching

### Current Routes
```cpp
server.route("GET", "/api/zones/", [&parkingSystem](const Request& req) {
    // Route expects: /api/zones/123
});

server.route("DELETE", "/api/zones/", [&parkingSystem](const Request& req) {
    // Route expects: /api/zones/123
});

server.route("GET", "/api/find/", [&parkingSystem](const Request& req) {
    // Route expects: /api/find/ABC-123
});
```

### The Problem
HTTP frameworks (like Crow) typically use exact path matching or regex patterns. Using a trailing slash like `/api/zones/` might not properly match `/api/zones/123`.

### Current ID Extraction
```cpp
int extract_id_from_path(const std::string& path, const std::string& prefix) {
    if (path.find(prefix) == 0) {
        std::string id_str = path.substr(prefix.length());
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
```

### Potential Failures
```cpp
// If path is: /api/zones/123?filter=active
std::string path = "/api/zones/123?filter=active";
int zoneId = extract_id_from_path(path, "/api/zones/");
// Result: zoneId = 123 ✅ Works

// But if route pattern doesn't match, it never gets here ❌

// If path has trailing slash: /api/zones/123/
// May not match pattern "/api/zones/"
```

### Frontend Calls
```typescript
async getZoneDetail(zoneId: number): Promise<ZoneDetail> {
    return this.fetch(`/zones/${zoneId}`);  // Calls /api/zones/123
}

async deleteZone(zoneId: number): Promise<...> {
    return this.fetch(`/zones/${zoneId}`, { method: 'DELETE' });
}

async findVehicle(licensePlate: string): Promise<...> {
    return this.fetch(`/find/${licensePlate}`);  // Calls /api/find/ABC-123
}
```

### Error Response
```
404 Not Found
Route /api/zones/123 not found
```

---

## Issue #6: JSON String Escaping

### Current Code (Vulnerable)
```cpp
// parking_system.cpp, line 383:
json << "\"zoneName\":\"" << zoneName << "\"";

// Example with problematic input:
std::string zoneName = "VIP's Lot";  // Contains apostrophe
json << "\"zoneName\":\"" << zoneName << "\"";
// Result: {"zoneName":"VIP's Lot"}  // ❌ INVALID JSON
```

### More Dangerous Examples
```cpp
// Input with quotes:
zoneName = "VIP \"Premium\" Lot";
// Output: {"zoneName":"VIP "Premium" Lot"}  // ❌ INVALID - quote breaks JSON

// Input with backslash:
zoneName = "VIP\\Lot";
// Output: {"zoneName":"VIP\Lot"}  // ❌ INVALID - backslash escapes quote

// Input with newline:
zoneName = "VIP\nLot";
// Output: {"zoneName":"VIP
// Lot"}  // ❌ INVALID - breaks JSON format
```

### Frontend Receives
```json
{"zoneName":"VIP "Premium" Lot"}
```

### Browser Error
```
SyntaxError: Unexpected token P in JSON at position 23
JSON.parse failed
```

### Proper Escaping Function Needed
```cpp
std::string escapeJsonString(const std::string& str) {
    std::string escaped;
    for (char c : str) {
        switch (c) {
            case '\"': escaped += "\\\""; break;
            case '\\': escaped += "\\\\"; break;
            case '\b': escaped += "\\b"; break;
            case '\f': escaped += "\\f"; break;
            case '\n': escaped += "\\n"; break;
            case '\r': escaped += "\\r"; break;
            case '\t': escaped += "\\t"; break;
            default: escaped += c; break;
        }
    }
    return escaped;
}

// Usage:
json << "\"zoneName\":\"" << escapeJsonString(zoneName) << "\"";
```

---

## Issue #7: Time Format Mismatch

### Current Backend
```cpp
// parking_system.cpp, line 278
std::string formatTime(const std::chrono::system_clock::time_point& time) {
    auto time_t = std::chrono::system_clock::to_time_t(time);
    std::stringstream ss;
    ss << std::put_time(std::localtime(&time_t), "%Y-%m-%d %H:%M:%S");
    return ss.str();
}

// Returns: "2024-01-15 14:30:45"
```

### Frontend Types Expect
```typescript
interface VehicleRecord {
    entryTime: string;  // ISO 8601 format expected
    exitTime?: string;
}

interface HistoryItem {
    entryTime: string;  // ISO format expected
    exitTime?: string;
}
```

### Problems
1. **Not ISO 8601**: Expects `2024-01-15T14:30:45Z` or similar
2. **No Timezone Info**: "2024-01-15 14:30:45" doesn't indicate timezone
3. **No Milliseconds**: Standard ISO includes milliseconds
4. **Local Time Issues**: Uses `std::localtime()` which depends on system timezone

### Frontend Expected
```json
{
  "entryTime": "2024-01-15T14:30:45.123Z",
  "exitTime": "2024-01-15T15:45:30.456Z"
}
```

### What Frontend Actually Gets
```json
{
  "entryTime": "2024-01-15 14:30:45",
  "exitTime": "2024-01-15 15:45:30"
}
```

### Frontend Parsing Issue
```typescript
// Frontend might try:
const entryTime = new Date(record.entryTime);
// Result: May parse incorrectly or show wrong time depending on timezone

// Correct ISO format:
const entryTime = new Date("2024-01-15T14:30:45Z");  // ✅ Works everywhere
```

### Correct Implementation
```cpp
std::string formatTimeISO(const std::chrono::system_clock::time_point& time) {
    auto time_t = std::chrono::system_clock::to_time_t(time);
    auto milliseconds = std::chrono::duration_cast<std::chrono::milliseconds>(
        time.time_since_epoch()) % 1000;
    
    std::stringstream ss;
    ss << std::put_time(std::gmtime(&time_t), "%Y-%m-%dT%H:%M:%S");
    ss << "." << std::setfill('0') << std::setw(3) << milliseconds.count() << "Z";
    return ss.str();
}

// Returns: "2024-01-15T14:30:45.123Z"
```

---

## Issue #8: URL Encoding

### Current Code
```cpp
// main.cpp, line 248
std::string licensePlate = req.path.substr(10); // Remove "/api/find/"
// URL decode spaces
size_t pos = 0;
while ((pos = licensePlate.find("%20", pos)) != std::string::npos) {
    licensePlate.replace(pos, 3, " ");
}
```

### Problem: Only Handles %20
```cpp
// What works:
// Input URL: /api/find/ABC%20123
// Output: "ABC 123" ✅

// What FAILS:
// Input URL: /api/find/ABC%2F123 (slash encoded)
// Output: "ABC%2F123" ❌ (slash NOT decoded)

// Input URL: /api/find/ABC%3D123 (equals encoded)
// Output: "ABC%3D123" ❌ (equals NOT decoded)
```

### Frontend
```typescript
// Frontend encodes license plate:
const licensePlate = "ABC/123";
const encodedPlate = encodeURIComponent(licensePlate);  // "ABC%2F123"
const url = `/find/${encodedPlate}`;  // "/find/ABC%2F123"
```

### Proper URL Decoding
```cpp
std::string urlDecode(const std::string& encoded) {
    std::string decoded;
    for (size_t i = 0; i < encoded.length(); ++i) {
        if (encoded[i] == '%' && i + 2 < encoded.length()) {
            int value = 0;
            sscanf(encoded.c_str() + i + 1, "%2x", &value);
            decoded += static_cast<char>(value);
            i += 2;
        } else if (encoded[i] == '+') {
            decoded += ' ';
        } else {
            decoded += encoded[i];
        }
    }
    return decoded;
}

// Usage:
std::string licensePlate = urlDecode(req.path.substr(10));
```

---

## Issue #9: No Parameter Validation

### Current Code
```cpp
// main.cpp, line 139
server.route("POST", "/api/zones", [&parkingSystem](const Request& req) {
    Response res;
    auto params = parse_json_body(req.body);
    
    std::string name = params["name"];  // ❌ No check if key exists
    int capacity = std::stoi(params["capacity"]);  // ❌ No try-catch
    
    if (name.empty() || capacity <= 0) {
        res.status_code = 400;
        res.set_json("{\"success\":false,\"error\":\"Invalid name or capacity\"}");
        return res;
    }
    // ...
});
```

### Crash Scenarios

**Scenario 1: Missing Key**
```json
// Frontend sends:
POST /api/zones
{ "name": "VIP" }

// Backend code:
int capacity = std::stoi(params["capacity"]);  // params["capacity"] = ""
// std::stoi("") throws std::invalid_argument exception
// Server crashes with unhandled exception!
```

**Scenario 2: Invalid Type**
```json
// Frontend sends:
POST /api/zones
{ "name": "VIP", "capacity": "abc" }

// Backend code:
int capacity = std::stoi(params["capacity"]);  // std::stoi("abc") throws
// Server crashes!
```

**Scenario 3: Malformed JSON**
```
// Frontend sends invalid JSON:
POST /api/allocate
{ licensePlate: "ABC", zoneId: 1 }  // Missing quotes around licensePlate

// parse_json_body() may return empty map or partial data
// No error thrown, silently fails
```

### Frontend Error
```
500 Internal Server Error
Connection reset by peer
```

---

## Issue #10: No Timeout or Health Checks

### Problem
- If backend crashes, frontend keeps waiting
- No mechanism to detect dead backend
- Connection hangs indefinitely

### Current Health Check
```typescript
// app/src/services/api.ts
async healthCheck(): Promise<{ status: string }> {
    return this.fetch('/health');
}

// But frontend never calls this automatically!
```

### Missing Frontend Code
```typescript
// Should add periodic health check:
async startHealthMonitor() {
    setInterval(async () => {
        try {
            await this.apiService.healthCheck();
            setBackendStatus('connected');
        } catch (error) {
            setBackendStatus('disconnected');
            showErrorAlert('Backend connection lost');
        }
    }, 5000);  // Every 5 seconds
}
```

---

## Summary of Code Changes Needed

### Backend Changes (Priority Order)

1. **Port Configuration**
   - Change port from 8080 to 8081

2. **CORS & OPTIONS**
   - Add OPTIONS route handler
   - Add CORS headers to all responses

3. **Response Wrapper**
   - Wrap all responses in `{ success, data }`
   - Standardize error format

4. **JSON Escaping**
   - Add `escapeJsonString()` function
   - Use it for all string values

5. **Time Format**
   - Change to ISO 8601 UTC
   - Add milliseconds

6. **URL Decoding**
   - Implement full `urlDecode()` function

7. **Route Patterns**
   - Fix dynamic route patterns
   - Use regex or proper parameterization

8. **Parameter Validation**
   - Add try-catch around stoi()
   - Validate all required fields

### Frontend Changes

1. **Error Handling**
   - Handle both old and new response formats during transition

2. **Health Monitoring**
   - Add background health checks

3. **Time Parsing**
   - Update to handle ISO format

4. **Display Format**
   - Update time display for consistency
