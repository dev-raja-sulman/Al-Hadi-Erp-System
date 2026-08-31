import { browser } from '$app/environment';
import { goto } from '$app/navigation';

function decodeJwt(token: string) {
	try {
		const base64Url = token.split('.')[1];
		const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
		const jsonPayload = decodeURIComponent(
			atob(base64)
				.split('')
				.map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
				.join('')
		);
		return JSON.parse(jsonPayload);
	} catch (e) {
		return null;
	}
}

class AuthState {
	token = $state<string | null>(browser ? localStorage.getItem('al_hadi_token') : null);
	isAuthenticated = $derived(!!this.token);
	
	// Decode user from token
	user = $derived.by(() => {
		if (!this.token) return null;
		return decodeJwt(this.token);
	});

	async login(email: string, password: string) {
		try {
			const res = await fetch(`/api/auth/login`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ email, password })
			});

			const data = await res.json();

			if (res.ok && data.requirePasswordChange) {
				return { success: true, requirePasswordChange: true, userId: data.userId };
			}

			if (res.ok && data.accessToken) {
				this.token = data.accessToken;
				if (browser) {
					localStorage.setItem('al_hadi_token', data.accessToken);
				}
				
				// Role redirect
				const decoded = decodeJwt(data.accessToken);
				if (decoded?.role === 'ADMIN') goto('/admin');
				else if (decoded?.role === 'TEACHER') goto('/teacher');
				else if (decoded?.role === 'STUDENT') goto('/student');
				
				return { success: true };
			} else {
				return { success: false, message: data.message || 'Login failed' };
			}
		} catch (err) {
			console.error('Login error:', err);
			return { success: false, message: 'Network error occurred' };
		}
	}

	async logout() {
		this.token = null;
		if (browser) {
			localStorage.removeItem('al_hadi_token');
		}
		goto('/login');
	}
}

export const auth = new AuthState();
