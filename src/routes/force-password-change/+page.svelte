<script lang="ts">
  import { auth } from '$lib/auth.svelte';
  import { goto } from '$app/navigation';
  import { Loader2 } from 'lucide-svelte';
  import { onMount } from 'svelte';
  import { api } from '$lib/api';

  let newPassword = $state('');
  let confirmPassword = $state('');
  let loading = $state(false);
  let error = $state<string | null>(null);
  let userId = $state<string | null>(null);
  let email = $state<string | null>(null);

  onMount(() => {
    userId = sessionStorage.getItem('temp_reset_user_id');
    email = sessionStorage.getItem('temp_reset_email');
    if (!userId || !email) {
      goto('/login');
    }
  });

  const handlePasswordChange = async (e: Event) => {
    e.preventDefault();
    error = null;
    
    if (newPassword !== confirmPassword) {
      error = "Passwords do not match";
      return;
    }

    loading = true;
    try {
      // Use standard fetch without api client since user is not technically authenticated with token yet
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, newPassword })
      });
      
      if (res.ok) {
        // Automatically log them in now
        const result = await auth.login(email as string, newPassword);
        if (result.success) {
          sessionStorage.removeItem('temp_reset_user_id');
          sessionStorage.removeItem('temp_reset_email');
          // auth.login already redirects
        } else {
          error = result.message || 'Login failed after password change';
        }
      } else {
        const data = await res.json().catch(() => ({}));
        error = data.message || 'Failed to change password';
      }
    } catch (err: any) {
      error = 'Network error occurred';
    } finally {
      loading = false;
    }
  };
</script>

<div class="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
  <div class="sm:mx-auto sm:w-full sm:max-w-md">
    <div class="w-16 h-16 rounded-2xl bg-amber-500 text-white flex items-center justify-center font-bold text-3xl mx-auto mb-4 shadow-sm">
      !
    </div>
    <h2 class="text-center text-3xl font-extrabold text-slate-900">Security Requirement</h2>
    <p class="mt-2 text-center text-sm text-slate-600">
      Please set a new password to secure your account.
    </p>
  </div>

  <div class="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
    <div class="bg-white py-8 px-4 shadow-sm sm:rounded-2xl sm:px-10 border border-slate-200">
      
      {#if error}
        <div class="mb-4 bg-red-50 text-red-700 p-3 rounded-lg text-sm font-medium">
          {error}
        </div>
      {/if}

      <form class="space-y-6" onsubmit={handlePasswordChange}>
        <div>
          <label for="newPassword" class="block text-sm font-medium text-slate-700">New Password</label>
          <div class="mt-1">
            <input id="newPassword" bind:value={newPassword} type="password" required class="appearance-none block w-full px-3 py-2 border border-slate-300 rounded-lg shadow-sm placeholder-slate-400 focus:outline-none focus:ring-brand focus:border-brand sm:text-sm">
          </div>
        </div>

        <div>
          <label for="confirmPassword" class="block text-sm font-medium text-slate-700">Confirm Password</label>
          <div class="mt-1">
            <input id="confirmPassword" bind:value={confirmPassword} type="password" required class="appearance-none block w-full px-3 py-2 border border-slate-300 rounded-lg shadow-sm placeholder-slate-400 focus:outline-none focus:ring-brand focus:border-brand sm:text-sm">
          </div>
        </div>

        <div>
          <button type="submit" disabled={loading} class="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-brand hover:bg-[#007060] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand disabled:opacity-50 transition-colors">
            {#if loading} <Loader2 size={20} class="animate-spin mr-2" /> {/if}
            Change Password & Sign In
          </button>
        </div>
      </form>
    </div>
  </div>
</div>
