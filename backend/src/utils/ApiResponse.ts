export class ApiResponse<T> {
  public success: boolean;
  public data?: T;
  public message?: string | Record<string, any>;
  public meta?: Record<string, any>;

  constructor(success: boolean, data?: T, message?: string | Record<string, any>, meta?: Record<string, any>) {
    this.success = success;
    if (data !== undefined) this.data = data;
    if (message !== undefined) this.message = message;
    if (meta !== undefined) this.meta = meta;
  }

  static success<T>(data: T, meta?: Record<string, any>): ApiResponse<T> {
    return new ApiResponse(true, data, undefined, meta);
  }

  static error(message: string, errors?: Record<string, any>): ApiResponse<null> {
    return new ApiResponse(false, null as unknown as null, errors || message);
  }
}
