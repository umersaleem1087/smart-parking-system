#pragma once

#include <string>
#include <map>
#include <functional>
#include <thread>
#include <vector>
#include <sstream>
#include <iostream>
#include <cstring>
#include <sys/socket.h>
#include <netinet/in.h>
#include <unistd.h>
#include <fcntl.h>

namespace simple_http {

// HTTP Request structure
struct Request {
    std::string method;
    std::string path;
    std::string version;
    std::map<std::string, std::string> headers;
    std::string body;
    std::map<std::string, std::string> query_params;
    
    std::string get_header(const std::string& key) const {
        auto it = headers.find(key);
        return it != headers.end() ? it->second : "";
    }
};

// HTTP Response structure
struct Response {
    int status_code = 200;
    std::map<std::string, std::string> headers;
    std::string body;
    
    Response() {
        headers["Content-Type"] = "text/plain";
    }
    
    void set_json(const std::string& json) {
        body = json;
        headers["Content-Type"] = "application/json";
    }
    
    std::string to_string() const {
        std::ostringstream oss;
        oss << "HTTP/1.1 " << status_code << " " << get_status_text() << "\r\n";
        
        for (const auto& [key, value] : headers) {
            oss << key << ": " << value << "\r\n";
        }
        
        oss << "Content-Length: " << body.length() << "\r\n";
        oss << "Connection: close\r\n";
        oss << "\r\n";
        oss << body;
        
        return oss.str();
    }
    
private:
    std::string get_status_text() const {
        switch (status_code) {
            case 200: return "OK";
            case 201: return "Created";
            case 400: return "Bad Request";
            case 404: return "Not Found";
            case 405: return "Method Not Allowed";
            case 500: return "Internal Server Error";
            default: return "Unknown";
        }
    }
};

// Route handler type
using Handler = std::function<Response(const Request&)>;

// Simple HTTP Server
class Server {
public:
    Server(int port = 8080) : port_(port), server_fd_(-1) {}
    
    ~Server() {
        stop();
    }
    
    // Register a route handler
    void route(const std::string& method, const std::string& path, Handler handler) {
        routes_[method + " " + path] = handler;
    }
    
    // Start the server
    void start() {
        server_fd_ = socket(AF_INET, SOCK_STREAM, 0);
        if (server_fd_ < 0) {
            throw std::runtime_error("Failed to create socket");
        }
        
        // Allow socket reuse
        int opt = 1;
        if (setsockopt(server_fd_, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt)) < 0) {
            throw std::runtime_error("Failed to set socket options");
        }
        
        sockaddr_in address;
        address.sin_family = AF_INET;
        address.sin_addr.s_addr = INADDR_ANY;
        address.sin_port = htons(port_);
        
        if (bind(server_fd_, (struct sockaddr*)&address, sizeof(address)) < 0) {
            throw std::runtime_error("Failed to bind socket");
        }
        
        if (listen(server_fd_, 10) < 0) {
            throw std::runtime_error("Failed to listen on socket");
        }
        
        std::cout << "Server started on port " << port_ << std::endl;
        
        running_ = true;
        while (running_) {
            sockaddr_in client_addr;
            socklen_t client_len = sizeof(client_addr);
            
            int client_fd = accept(server_fd_, (struct sockaddr*)&client_addr, &client_len);
            if (client_fd < 0) {
                if (running_) {
                    std::cerr << "Failed to accept connection" << std::endl;
                }
                continue;
            }
            
            // Handle client in a new thread
            std::thread client_thread([this, client_fd]() {
                handle_client(client_fd);
            });
            client_thread.detach();
        }
    }
    
    void stop() {
        running_ = false;
        if (server_fd_ >= 0) {
            close(server_fd_);
            server_fd_ = -1;
        }
    }

private:
    int port_;
    int server_fd_;
    bool running_ = false;
    std::map<std::string, Handler> routes_;
    
    void handle_client(int client_fd) {
        char buffer[8192];
        ssize_t bytes_read = recv(client_fd, buffer, sizeof(buffer) - 1, 0);
        
        if (bytes_read <= 0) {
            close(client_fd);
            return;
        }
        
        buffer[bytes_read] = '\0';
        std::string request_str(buffer);
        
        Request req = parse_request(request_str);
        Response res = handle_request(req);
        
        std::string response_str = res.to_string();
        send(client_fd, response_str.c_str(), response_str.length(), 0);
        
        close(client_fd);
    }
    
    Request parse_request(const std::string& request_str) {
        Request req;
        std::istringstream iss(request_str);
        std::string line;
        
        // Parse request line
        if (std::getline(iss, line)) {
            std::istringstream line_iss(line);
            line_iss >> req.method >> req.path >> req.version;
            
            // Parse query parameters
            size_t query_pos = req.path.find('?');
            if (query_pos != std::string::npos) {
                std::string query = req.path.substr(query_pos + 1);
                req.path = req.path.substr(0, query_pos);
                parse_query_string(query, req.query_params);
            }
        }
        
        // Parse headers
        while (std::getline(iss, line) && line != "\r") {
            size_t colon_pos = line.find(':');
            if (colon_pos != std::string::npos) {
                std::string key = line.substr(0, colon_pos);
                std::string value = line.substr(colon_pos + 1);
                // Trim whitespace
                value.erase(0, value.find_first_not_of(" \t"));
                value.erase(value.find_last_not_of(" \t\r") + 1);
                req.headers[key] = value;
            }
        }
        
        // Parse body
        std::string body;
        while (std::getline(iss, line)) {
            body += line + "\n";
        }
        req.body = body;
        
        return req;
    }
    
    void parse_query_string(const std::string& query, std::map<std::string, std::string>& params) {
        std::istringstream iss(query);
        std::string pair;
        
        while (std::getline(iss, pair, '&')) {
            size_t eq_pos = pair.find('=');
            if (eq_pos != std::string::npos) {
                std::string key = pair.substr(0, eq_pos);
                std::string value = pair.substr(eq_pos + 1);
                params[key] = value;
            }
        }
    }
    
    Response handle_request(const Request& req) {
        Response res;
        
        // Add CORS headers
        res.headers["Access-Control-Allow-Origin"] = "*";
        res.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS";
        res.headers["Access-Control-Allow-Headers"] = "Content-Type";
        
        // Handle OPTIONS preflight
        if (req.method == "OPTIONS") {
            res.status_code = 200;
            return res;
        }
        
        // Debug output
        std::cout << "Request: " << req.method << " " << req.path << std::endl;
        std::cout << "Registered routes:" << std::endl;
        for (const auto& [key, handler] : routes_) {
            std::cout << "  " << key << std::endl;
        }
        
        // Find route handler - try exact match first
        std::string route_key = req.method + " " + req.path;
        std::cout << "Looking for route: '" << route_key << "'" << std::endl;
        
        auto it = routes_.find(route_key);
        
        if (it != routes_.end()) {
            std::cout << "Found exact match!" << std::endl;
            return it->second(req);
        }
        
        // Check for prefix routes (e.g., /api/zones/ matches /api/zones/123)
        for (const auto& [key, handler] : routes_) {
            size_t space_pos = key.find(' ');
            if (space_pos == std::string::npos) continue;
            
            std::string route_method = key.substr(0, space_pos);
            std::string route_path = key.substr(space_pos + 1);
            
            std::cout << "Checking route: " << route_method << " " << route_path << std::endl;
            
            // Check if route ends with / and request path starts with this prefix
            if (route_method == req.method && !route_path.empty() && route_path.back() == '/') {
                if (req.path.find(route_path) == 0) {
                    std::cout << "Found prefix match!" << std::endl;
                    return handler(req);
                }
            }
            
            // Also check parameterized route matching
            if (route_method == req.method && match_path(route_path, req.path)) {
                std::cout << "Found pattern match!" << std::endl;
                return handler(req);
            }
        }
        
        // 404 Not Found
        std::cout << "No route found, returning 404" << std::endl;
        res.status_code = 404;
        res.set_json("{\"error\":\"Not found\"}");
        return res;
    }
    
    bool match_path(const std::string& pattern, const std::string& path) {
        // Simple pattern matching for routes like /api/zones/<id>
        std::vector<std::string> pattern_parts = split(pattern, '/');
        std::vector<std::string> path_parts = split(path, '/');
        
        if (pattern_parts.size() != path_parts.size()) {
            return false;
        }
        
        for (size_t i = 0; i < pattern_parts.size(); i++) {
            if (pattern_parts[i].empty()) continue;
            
            // Check if this is a parameter (starts with < and ends with >)
            if (pattern_parts[i][0] == '<' && pattern_parts[i].back() == '>') {
                continue;  // Parameter matches anything
            }
            
            if (pattern_parts[i] != path_parts[i]) {
                return false;
            }
        }
        
        return true;
    }
    
    std::vector<std::string> split(const std::string& s, char delimiter) {
        std::vector<std::string> tokens;
        std::istringstream iss(s);
        std::string token;
        
        while (std::getline(iss, token, delimiter)) {
            tokens.push_back(token);
        }
        
        return tokens;
    }
};

// JSON helper functions
namespace json {
    inline std::string object(const std::map<std::string, std::string>& pairs) {
        std::ostringstream oss;
        oss << "{";
        bool first = true;
        for (const auto& [key, value] : pairs) {
            if (!first) oss << ",";
            first = false;
            oss << "\"" << key << "\":" << value;
        }
        oss << "}";
        return oss.str();
    }
    
    inline std::string array(const std::vector<std::string>& items) {
        std::ostringstream oss;
        oss << "[";
        for (size_t i = 0; i < items.size(); i++) {
            if (i > 0) oss << ",";
            oss << items[i];
        }
        oss << "]";
        return oss.str();
    }
    
    inline std::string string(const std::string& s) {
        return "\"" + s + "\"";
    }
    
    inline std::string number(int n) {
        return std::to_string(n);
    }
    
    inline std::string number(double n) {
        std::ostringstream oss;
        oss << n;
        return oss.str();
    }
    
    inline std::string boolean(bool b) {
        return b ? "true" : "false";
    }
    
    inline std::string null() {
        return "null";
    }
}

} // namespace simple_http
