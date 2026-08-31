import { auth } from './auth.svelte';

const API_BASE_URL = 'http://localhost:3001/api';

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string | any;
}

export const api = {
  async get<T = any>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, 'GET');
  },
  
  async post<T = any>(endpoint: string, body: any): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, 'POST', body);
  },
  
  async put<T = any>(endpoint: string, body: any): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, 'PUT', body);
  },
  
  async patch<T = any>(endpoint: string, body: any): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, 'PATCH', body);
  },
  
  async delete<T = any>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, 'DELETE');
  },
  
  async request<T = any>(endpoint: string, method: string, body?: any): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    
    if (auth.token) {
      headers['Authorization'] = `Bearer ${auth.token}`;
    }
    
    const url = endpoint.startsWith('http') ? endpoint : '/api' + (endpoint.startsWith('/') ? endpoint : '/' + endpoint);
    
    const config: RequestInit = {
      method,
      headers,
    };
    
    if (body) {
      config.body = JSON.stringify(body);
    }
    
    try {
      const response = await fetch(url, config);
      
      if (response.status === 401 || response.status === 403) {
        auth.logout();
        return { success: false, error: 'Unauthorized or session expired' };
      }
      
      const data = await response.json().catch(() => null);
      
      if (!response.ok) {
        return { success: false, error: data?.message || data?.error || 'Request failed' };
      }
      
      return { success: true, data };
    } catch (err: any) {
      console.error('API Client Error:', err);
      return { success: false, error: err.message || 'Network error' };
    }
  }
};
