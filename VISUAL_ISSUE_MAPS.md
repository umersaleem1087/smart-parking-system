# Visual Issue Maps - UI ↔ Backend Communication

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                     BROWSER (React/TypeScript)                  │
│  Port: 5173 (Vite Dev Server)                                   │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  ApiService (app/src/services/api.ts)                   │  │
│  │  API_BASE_URL = 'http://localhost:8081/api'             │  │
│  │                                                          │  │
│  │  Methods:                                                │  │
│  │  • getStats()      → GET /stats                         │  │
│  │  • getZones()      → GET /zones                         │  │
│  │  • getZoneDetail() → GET /zones/{id}                    │  │
│  │  • allocateVehicle() → POST /allocate                   │  │
│  │  • releaseVehicle() → POST /release                     │  │
│  │  • findVehicle()   → GET /find/{plate}                  │  │
│  │  • getRecords()    → GET /records                       │  │
│  │  • getHistory()    → GET /history                       │  │
│  │  • undo()          → POST /undo                         │  │
│  └──────────────────────────────────────────────────────────┘  │
│                          ↓ HTTP                                  │
└─────────────────────────────────────────────────────────────────┘

        ❌ CORS Issues (Missing Headers)
        ❌ No OPTIONS Preflight Handling
        ❌ Port 8081 requested, backend on 8080
        
┌─────────────────────────────────────────────────────────────────┐
│              C++ Backend (Crow Framework)                        │
│  Port: 8080 ❌ (Should be 8081)                                 │
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Routes (app/src/main.cpp)                              │  │
│  │                                                          │  │
│  │  GET /api/health       ✅ Works but missing CORS         │  │
│  │  GET /api/stats        ⚠️ Wrong response format         │  │
│  │  GET /api/zones        ⚠️ Wrong response format         │  │
│  │  POST /api/zones       ⚠️ No validation, missing CORS    │  │
│  │  GET /api/zones/:id    ❌ Route pattern issue           │  │
│  │  DELETE /api/zones/:id ❌ Route pattern issue           │  │
│  │  POST /api/allocate    ❌ Missing preflight, escaping    │  │
│  │  POST /api/release     ❌ Missing preflight             │  │
│  │  POST /api/undo        ❌ Missing preflight             │  │
│  │  GET /api/find/:plate  ⚠️ URL decoding issue            │  │
│  │  GET /api/records      ⚠️ Time format wrong              │  │
│  │  GET /api/history      ⚠️ Time format wrong              │  │
│  │                                                          │  │
│  └──────────────────────────────────────────────────────────┘  │
│                          ↓                                       │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  ParkingSystem (parking_system.cpp)                     │  │
│  │  • Zone management                                       │  │
│  │  • Vehicle allocation/release                           │  │
│  │  • Record tracking                                       │  │
│  │                                                          │  │
│  │  ⚠️ JSON escaping issues                                │  │
│  │  ⚠️ Time format (local, not ISO)                        │  │
│  │  ⚠️ No error validation                                 │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Issue #1: Connection Phase

```
Browser (localhost:5173)                Backend
         │                                 │
         │   Try to connect to :8081      │
         │──────────────────────────────→  │
         │                            :8080 ❌
         │                                 │
         │         Connection Refused      │
         │←────────────────────────────────│
         │                                 │
    ❌ ERROR: Cannot reach backend        
    
Expected: Backend on :8081
Actual:   Backend on :8080
Fix:      Update main.cpp line 76
```

---

## Issue #2: CORS Preflight Phase

```
Browser (http://localhost:5173)
         │
         │ OPTIONS /api/allocate
         │ Origin: http://localhost:5173
         │ Access-Control-Request-Method: POST
         │────────────────────────────────────→ Backend (http://localhost:8081)
         │                                      │
         │                                      │ ❌ No OPTIONS route
         │                                      │ 404 Not Found
         │                                      │ (No CORS headers)
         │←──────────────────────────────────────│
         │                                      │
    ❌ Browser blocks the actual request
    
Expected: Backend responds with:
  HTTP 200 OK
  Access-Control-Allow-Origin: *
  Access-Control-Allow-Methods: POST, GET, DELETE, OPTIONS
  Access-Control-Allow-Headers: Content-Type
  
Actual:   404 Not Found (no OPTIONS route)

Fix:      Add OPTIONS route handler
          Add CORS headers
```

---

## Issue #3: Response Format Mismatch

```
ENDPOINT: GET /api/stats

Frontend expects:
┌─────────────────────────────────┐
│ ApiService.getStats()           │
│  ↓                              │
│ fetch('/stats')                 │
│  ↓                              │
│ Expected: ParkingStats {        │
│   totalZones: number            │
│   totalSlots: number            │
│   occupied: number              │
│   available: number             │
│   activeVehicles: number        │
│   completed: number             │
│ }                               │
└─────────────────────────────────┘

Backend Returns:
┌─────────────────────────────────┐
│ parkingSystem.getStatsJson()    │
│  ↓                              │
│ returns:                        │
│ {                               │
│   "totalZones":3,               │
│   "totalSlots":100,             │
│   "occupied":5,                 │
│   "available":95,               │
│   "activeVehicles":5,           │
│   "completed":10                │
│ }                               │
└─────────────────────────────────┘

⚠️ Works by accident because object structure matches
   But error handling inconsistency causes issues

ENDPOINT: POST /api/allocate

Frontend expects wrapper:
┌─────────────────────────────────┐
│ {                               │
│   success: boolean              │
│   data?: T                       │
│   error?: string                │
│   message?: string              │
│ }                               │
└─────────────────────────────────┘

Backend Returns (correct):
┌─────────────────────────────────┐
│ {                               │
│   "success": true,              │
│   "message": "Vehicle allocated"│
│ }                               │
└─────────────────────────────────┘

⚠️ Sometimes with 'message', sometimes with 'data'
   Inconsistent across endpoints
```

---

## Issue #4: JSON Escaping Problem

```
Zone Name: VIP's Lot

Frontend Input:
┌──────────────────────────┐
│ name = "VIP's Lot"       │
│ API.createZone(name)     │
└──────────────────────────┘
           ↓
Request Body:
┌──────────────────────────────────────────┐
│ {"name":"VIP's Lot","capacity":20}       │
└──────────────────────────────────────────┘
           ↓
Backend Processing (parking_system.cpp):
┌──────────────────────────────────────────┐
│ json << "\"name\":\"" << name << "\"";   │
│ // No escaping!                          │
│ Result: "name":"VIP's Lot"               │
└──────────────────────────────────────────┘
           ↓
JSON Response:
┌────────────────────────────────────────────┐
│ {                                          │
│   "zones": [                               │
│     {"id":1,"name":"VIP's Lot"}            │
│   ]                                        │
│ }                                          │
└────────────────────────────────────────────┘
           ↓
Browser parses:
┌────────────────────────────────────────────┐
│ ✅ Works! (Modern JSON parsers are lenient)│
│    But still invalid technically           │
└────────────────────────────────────────────┘

Dangerous Case: VIP "Premium" Lot

Backend generates:
┌────────────────────────────────────────────┐
│ "name":"VIP "Premium" Lot"                 │
│       ^          ^                         │
│       │          └─ Quote closes string!   │
│       └─ Quote opens string                │
└────────────────────────────────────────────┘

Browser tries to parse:
┌────────────────────────────────────────────┐
│ SyntaxError: Unexpected token P in JSON    │
│ at position 10 (the "P" in "Premium")      │
│                                            │
│ ❌ REQUEST FAILS                           │
└────────────────────────────────────────────┘
```

---

## Issue #5: Time Format Mismatch

```
Backend Storage (C++):
┌──────────────────────────────────────┐
│ std::chrono::system_clock::time_point│
│ Internal: nanoseconds since epoch    │
└──────────────────────────────────────┘

Backend Formatting (parking_system.cpp:278):
┌──────────────────────────────────────┐
│ std::put_time(std::localtime(&time), │
│   "%Y-%m-%d %H:%M:%S")               │
│                                      │
│ Result: "2024-01-15 14:30:45"        │
│         └─ Uses LOCAL time!          │
│         └─ No timezone info          │
│         └─ No milliseconds           │
│         └─ Not ISO 8601              │
└──────────────────────────────────────┘

Frontend Expectation:
┌──────────────────────────────────────┐
│ ISO 8601 UTC Format:                 │
│ "2024-01-15T14:30:45.123Z"           │
│  └─ T separator                      │
│  └─ Milliseconds                     │
│  └─ Z = UTC timezone                 │
└──────────────────────────────────────┘

Issues This Causes:

1. Different Timezones:
   Server in UTC:   "2024-01-15 14:30:45"
   Server in EST:   "2024-01-15 09:30:45" (same moment!)
   Frontend: ❌ Displays wrong time

2. Parsing Problems:
   new Date("2024-01-15 14:30:45")
   Result: May parse as UTC, local, or undefined
   Behavior varies by browser

3. Time Calculations:
   Duration = exitTime - entryTime
   Inconsistent results due to timezone

Fix: Use ISO 8601 UTC
"2024-01-15T14:30:45.123Z"
```

---

## Issue #6: Dynamic Route Pattern

```
Frontend Call:
┌────────────────────────────────────┐
│ getZoneDetail(zoneId: 5)           │
│  ↓                                 │
│ GET /api/zones/5                   │
└────────────────────────────────────┘

Backend Route Definition:
┌────────────────────────────────────┐
│ server.route("GET", "/api/zones/", │
│    [](const Request& req) {        │
│      ...                           │
│    });                             │
└────────────────────────────────────┘

Route Matching Issue:

Does "/api/zones/" match "/api/zones/5" ?

Possibility 1: Exact Match Required
  "/api/zones/" vs "/api/zones/5"
  ❌ NO MATCH → 404 Not Found

Possibility 2: Prefix Match (Framework specific)
  "/api/zones/" ← prefix
  "/api/zones/5" ← incoming request
  ✅ MATCHES → Route handler called
  
Actual Behavior: Depends on HTTP framework
"simple_http.hpp" implementation unclear

Solution needed: Fix route patterns
Use one of:
  • "/api/zones/{id}" (parameter syntax)
  • Regex: "/api/zones/([0-9]+)"
  • Or fix the HTTP server framework
```

---

## Issue #7: URL Encoding

```
Frontend:
┌──────────────────────────────────┐
│ licensePlate = "ABC/123"         │
│  ↓                               │
│ findVehicle("ABC/123")           │
│  ↓                               │
│ URL: encodeURIComponent(value)   │
│ Result: "ABC%2F123"              │
│         (/ = %2F)                │
│  ↓                               │
│ GET /api/find/ABC%2F123          │
└──────────────────────────────────┘

Backend (main.cpp:248):
┌──────────────────────────────────────┐
│ std::string licensePlate =           │
│   req.path.substr(10);               │
│ // Result: "ABC%2F123"               │
│                                      │
│ // URL decode only %20:              │
│ while (licensePlate.find("%20")) {   │
│   licensePlate.replace("%20", " "); │
│ }                                    │
│ // Result: "ABC%2F123" (no change!) │
│                                      │
│ ❌ Slash NOT decoded!                │
└──────────────────────────────────────┘

Result:
Query DB for licensePlate = "ABC%2F123"
DB has licensePlate = "ABC/123"
❌ NO MATCH → Vehicle not found

Correct Decoding Needed:
┌──────────────────────────────────────┐
│ "ABC%2F123" → "ABC/123"              │
│ "ABC%20123" → "ABC 123"              │
│ "ABC%3D123" → "ABC=123"              │
│ etc.                                 │
└──────────────────────────────────────┘
```

---

## Full Request/Response Lifecycle (Current, Broken)

```
SCENARIO: User parks a vehicle

1. Frontend (app/src/App.tsx)
   ┌─────────────────────────────────┐
   │ onClick="handleAllocateVehicle" │
   │  licensePlate: "ABC-123"        │
   │  zoneId: 1                      │
   └─────────────────────────────────┘
           ↓
2. ApiService.allocateVehicle()
   ┌──────────────────────────────────────────────┐
   │ fetch('http://localhost:8081/api/allocate', {│
   │   method: 'POST',                           │
   │   headers: { 'Content-Type': 'application/json' },│
   │   body: JSON.stringify({                    │
   │     licensePlate: "ABC-123",                │
   │     zoneId: 1                               │
   │   })                                        │
   │ })                                          │
   └──────────────────────────────────────────────┘
           ↓
3. Browser CORS Preflight
   ┌──────────────────────────────────────┐
   │ OPTIONS /api/allocate                │
   │ Origin: http://localhost:5173        │
   │ Access-Control-Request-Method: POST  │
   └──────────────────────────────────────┘
           ↓ (over network to 8081)
           ❌ ERROR: Connection refused to port 8081
           (Backend on 8080)
           
           OR IF PORT CORRECT:
           
           ↓ (to http://localhost:8081)
4. Backend receives OPTIONS request
   ┌────────────────────────────────────┐
   │ ❌ No OPTIONS route defined        │
   │ Returns: 404 Not Found             │
   │ (No CORS headers)                  │
   └────────────────────────────────────┘
           ↓
5. Browser sees 404 response
   ┌────────────────────────────────────┐
   │ ❌ Preflight failed                │
   │ Blocks the actual POST request     │
   │ Error in console: CORS policy      │
   └────────────────────────────────────┘
           
6. User sees error: Network error / CORS error


ALTERNATE PATH (if port/preflight worked):

4. Backend receives POST /api/allocate
   ┌─────────────────────────────────────────────┐
   │ Parse JSON body: {"licensePlate":"ABC-123"} │
   │ Extract zoneId = 1                          │
   │                                             │
   │ Call parkingSystem.allocateVehicle(...)     │
   │ Response created:                           │
   │ {                                           │
   │   "success": true,                          │
   │   "message": "Vehicle allocated to VIP-1"   │
   │ }                                           │
   │                                             │
   │ ⚠️ Missing CORS headers!                    │
   │ Returns response                            │
   └─────────────────────────────────────────────┘
           ↓
5. Browser receives response
   ┌──────────────────────────────────────────────┐
   │ HTTP 200 OK                                  │
   │ Content-Type: application/json               │
   │ (Missing: Access-Control-Allow-Origin)       │
   │                                              │
   │ {"success":true,"message":"..."}             │
   │                                              │
   │ ❌ CORS error: Missing Access-Control-...    │
   │ Browser blocks response access               │
   └──────────────────────────────────────────────┘
           ↓
6. Frontend never receives response
   ┌────────────────────────────────────┐
   │ fetch() promise rejects with error │
   │ "Failed to fetch" (CORS)           │
   └────────────────────────────────────┘
           ↓
7. Frontend handles error
   ┌────────────────────────────────────┐
   │ catch (error) {                    │
   │   console.error(error);            │
   │   setError("CORS error");          │
   │ }                                  │
   └────────────────────────────────────┘
           
8. User sees: "Network Error" or CORS message
   ✓ Vehicle actually got parked in database!
   ✗ But user thinks it failed
```

---

## Fix Priority Visual

```
Port Issue (1 file change):
[ ████████████████████████████ ] 5 minutes
├─ main.cpp line 76: 8080 → 8081

CORS & Preflight (30-40 lines):
[ ██████████████████████████████████████ ] 15 minutes
├─ Add CORS headers function
├─ Add OPTIONS route
├─ Apply to all responses

Response Format (100-200 lines):
[ ███████████████████████████████████ ] 30 minutes
├─ Create JSON wrapper function
├─ Update all endpoint responses
├─ Test response structure

JSON Escaping (50 lines):
[ ████████████████████ ] 15 minutes
├─ Add escapeJsonString() function
├─ Use in all string serialization

Time Format (20 lines):
[ ████████████ ] 10 minutes
├─ Update formatTime() function
├─ Use ISO 8601 UTC format

URL Decoding (30 lines):
[ ████████████ ] 10 minutes
├─ Add urlDecode() function
├─ Use in /find endpoint

Route Patterns (20-30 lines):
[ ████████████████ ] 20 minutes
├─ Verify HTTP framework
├─ Fix route definitions

Parameter Validation (100 lines):
[ ████████████████ ] 20 minutes
├─ Add try-catch blocks
├─ Validate required fields

Total Effort: ~2-3 hours for all fixes
Quick fixes (first 4): ~30 minutes
```

---
