"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiResponse = void 0;
class ApiResponse {
    success;
    data;
    error;
    meta;
    constructor(success, data, error, meta) {
        this.success = success;
        if (data !== undefined)
            this.data = data;
        if (error !== undefined)
            this.error = error;
        if (meta !== undefined)
            this.meta = meta;
    }
    static success(data, meta) {
        return new ApiResponse(true, data, undefined, meta);
    }
    static error(message, errors) {
        return new ApiResponse(false, null, errors || message);
    }
}
exports.ApiResponse = ApiResponse;
