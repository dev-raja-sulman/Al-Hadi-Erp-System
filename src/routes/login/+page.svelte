<script lang="ts">
  import { auth } from '$lib/auth.svelte';
  import { goto } from '$app/navigation';
  import { Loader2 } from 'lucide-svelte';
  import { onMount } from 'svelte';

  let email = $state('');
  let password = $state('');
  let loading = $state(false);
  let error = $state<string | null>(null);

  onMount(() => {
    if (auth.isAuthenticated) {
      if (auth.user?.role === 'ADMIN') goto('/admin');
      else if (auth.user?.role === 'TEACHER') goto('/teacher');
      else if (auth.user?.role === 'STUDENT') goto('/student');
    }
  });

  const handleLogin = async (e: Event) => {
    e.preventDefault();
    error = null;
    loading = true;

    try {
      const result = await auth.login(email, password);
      
      if (result.success) {
        if (result.requirePasswordChange) {
          // Temporarily store userId in sessionStorage for the password reset page
          sessionStorage.setItem('temp_reset_user_id', result.userId);
          sessionStorage.setItem('temp_reset_email', email);
          goto('/force-password-change');
        } else {
          const role = auth.user?.role;
          if (role === 'ADMIN') goto('/admin');
          else if (role === 'TEACHER') goto('/teacher');
          else if (role === 'STUDENT') goto('/student');
          else goto('/');
        }
      } else {
        error = result.message || 'Login failed';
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
    <div class="w-16 h-16 rounded-2xl bg-brand text-white flex items-center justify-center font-bold text-3xl mx-auto mb-4 shadow-sm">
      EP
    </div>
    <h2 class="text-center text-3xl font-extrabold text-slate-900">EduPortal ERP</h2>
    <p class="mt-2 text-center text-sm text-slate-600">
      Sign in to your account
    </p>
  </div>

  <div class="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
    <div class="bg-white py-8 px-4 shadow-sm sm:rounded-2xl sm:px-10 border border-slate-200">
      
      {#if error}
        <div class="mb-4 bg-red-50 text-red-700 p-3 rounded-lg text-sm font-medium">
          {error}
        </div>
      {/if}

      <form class="space-y-6" onsubmit={handleLogin}>
        <div>
          <label for="email" class="block text-sm font-medium text-slate-700">Email address</label>
          <div class="mt-1">
            <input id="email" bind:value={email} name="email" type="email" autocomplete="email" required class="appearance-none block w-full px-3 py-2 border border-slate-300 rounded-lg shadow-sm placeholder-slate-400 focus:outline-none focus:ring-brand focus:border-brand sm:text-sm">
          </div>
        </div>

        <div>
          <label for="password" class="block text-sm font-medium text-slate-700">Password</label>
          <div class="mt-1">
            <input id="password" bind:value={password} name="password" type="password" autocomplete="current-password" required class="appearance-none block w-full px-3 py-2 border border-slate-300 rounded-lg shadow-sm placeholder-slate-400 focus:outline-none focus:ring-brand focus:border-brand sm:text-sm">
          </div>
        </div>

        <div>
          <button type="submit" disabled={loading} class="w-full flex justify-center items-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-brand hover:bg-[#007060] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand disabled:opacity-50 transition-colors">
            {#if loading} <Loader2 size={16} class="animate-spin mr-2" /> {/if}
            Sign in
          </button>
        </div>
      </form>
    </div>
  </div>
</div>
