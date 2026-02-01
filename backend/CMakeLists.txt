cmake_minimum_required(VERSION 3.14)
project(SmartParkingSystem)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Find required packages
find_package(Threads REQUIRED)

# Include directories
include_directories(include)
include_directories(Crow-1.0-5/include)
include_directories(/usr/include)
include_directories(/usr/local/include)

# Source files
set(SOURCES
    src/main.cpp
    src/parking_system.cpp
)

# Create executable
add_executable(parking_server ${SOURCES})

# Link libraries
target_link_libraries(parking_server 
    Threads::Threads
)

# Install target
install(TARGETS parking_server DESTINATION bin)
