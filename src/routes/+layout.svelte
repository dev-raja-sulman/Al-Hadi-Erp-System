<script lang="ts">
  import './layout.css';
  import { page } from '$app/stores';
  import { LayoutDashboard, GraduationCap, CalendarDays, Banknote, BookOpen, Settings, Search, Bell, Clock, CircleHelp, LogOut } from 'lucide-svelte';
  import { auth } from '$lib/auth.svelte';
  import { api } from '$lib/api';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  let { children } = $props();
  
  let unreadNotificationsCount = $state(0);
  let notifications = $state<any[]>([]);
  let showNotifications = $state(false);

  onMount(async () => {
    if (!auth.token && $page.url.pathname !== '/login' && $page.url.pathname !== '/force-password-change') {
      goto('/login');
    } else if (auth.token && ($page.url.pathname === '/login' || $page.url.pathname === '/force-password-change')) {
      // unless they are currently in the middle of force-password-change with a temp_reset_user_id
      if ($page.url.pathname === '/force-password-change' && sessionStorage.getItem('temp_reset_user_id')) {
        // allow them to stay
      } else {
        if (auth.user?.role === 'ADMIN') goto('/admin');
        else if (auth.user?.role === 'TEACHER') goto('/teacher');
        else if (auth.user?.role === 'STUDENT') goto('/student');
      }
    }

    if (auth.isAuthenticated) {
      await fetchNotifications();
    }
  });

  async function fetchNotifications() {
    const res = await api.get('/notifications');
    if (res.success && res.data) {
      notifications = res.data.data || [];
      unreadNotificationsCount = res.data.meta?.unreadCount || 0;
    }
  }

  async function markAsRead(id: string) {
    await api.patch(/notifications//read, {});
    await fetchNotifications();
  }

  async function markAllAsRead() {
    await api.patch('/notifications/read-all', {});
    await fetchNotifications();
    showNotifications = false;
  }

  const navItems = [
    { label: 'Dashboard', icon: LayoutDashboard, href: '/admin' },
    { label: 'Academic / Classes', icon: GraduationCap, href: '/admin/classes' },
    { label: 'Attendance', icon: CalendarDays, href: '/admin/attendance' },
    { label: 'Students', icon: Banknote, href: '/admin/students' },
    { label: 'Teachers', icon: BookOpen, href: '/admin/teachers' },
    { label: 'Settings', icon: Settings, href: '/admin/settings' },
  ];
</script>

{#if $page.url.pathname === '/login' || $page.url.pathname === '/force-password-change'}
  {@render children()}
{:else}
<div class="flex h-screen w-screen overflow-hidden bg-[#f8f9fc] text-slate-900 font-sans">
  
  <!-- Sidebar -->
  <aside class="w-64 flex-shrink-0 flex flex-col justify-between bg-[#f8f9fc] border-r border-slate-200 z-20">
    <div>
      <!-- Logo Area -->
      <div class="h-20 flex items-center px-6 border-b border-slate-200">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-brand text-white flex items-center justify-center font-bold text-lg">
            EP
          </div>
          <div>
            <h1 class="font-bold text-[#0f4a46] leading-tight text-lg">EduPortal<br/>ERP</h1>
            <p class="text-[10px] text-slate-500 font-medium">Institute Management</p>
          </div>
        </div>
      </div>

      <!-- Navigation -->
      <nav class="p-4 space-y-1">
        {#if auth.user?.role === 'ADMIN'}
          {#each navItems as item}
            <a 
              href={item.href} 
              class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors
              {$page.url.pathname === item.href || ($page.url.pathname.startsWith(item.href) && item.href !== '/admin')
                ? 'bg-brand text-white shadow-sm' 
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}"
            >
              <svelte:component this={item.icon} size={18} class="{$page.url.pathname === item.href || ($page.url.pathname.startsWith(item.href) && item.href !== '/admin') ? 'text-white' : 'text-slate-500'}" />
              {item.label}
            </a>
          {/each}
        {:else if auth.user?.role === 'TEACHER'}
            <a 
              href="/teacher" 
              class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors {$page.url.pathname === '/teacher' ? 'bg-brand text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}"
            >
              <LayoutDashboard size={18} class="{$page.url.pathname === '/teacher' ? 'text-white' : 'text-slate-500'}" />
              Dashboard
            </a>
        {:else if auth.user?.role === 'STUDENT'}
            <a 
              href="/student" 
              class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors {$page.url.pathname === '/student' ? 'bg-brand text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}"
            >
              <LayoutDashboard size={18} class="{$page.url.pathname === '/student' ? 'text-white' : 'text-slate-500'}" />
              Dashboard
            </a>
        {/if}
      </nav>
    </div>

    <!-- Settings (Bottom) -->
    <div class="p-4 border-t border-slate-200">
      {#if auth.user?.role === 'ADMIN'}
        <a href="/settings" class="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors">
          <Settings size={18} class="text-slate-500" />
          Settings
        </a>
      {/if}
      <button onclick={() => auth.logout()} class="w-full mt-2 flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 transition-colors">
        <LogOut size={18} />
        Sign Out
      </button>
    </div>
  </aside>

  <!-- Main Canvas -->
  <div class="flex flex-1 flex-col h-full overflow-hidden bg-white">
    
    <!-- Topbar -->
    <header class="h-20 flex-shrink-0 flex items-center justify-between border-b border-slate-200 bg-white px-8">
      
      <!-- Search Bar -->
      <div class="relative w-96">
        <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search size={16} class="text-slate-400" />
        </div>
        <input 
          type="text" 
          placeholder="Search..." 
          class="w-full pl-10 pr-4 py-2 bg-[#f4f6f9] border-none rounded-full text-sm text-slate-700 placeholder-slate-400 focus:ring-2 focus:ring-brand outline-none"
        />
      </div>

      <!-- Right Actions -->
      <div class="flex items-center gap-6">
        <div class="flex items-center gap-4 text-slate-500">
          <div class="relative">
            <button class="hover:text-slate-700 relative" onclick={() => showNotifications = !showNotifications}>
              <Bell size={20} />
              {#if unreadNotificationsCount > 0}
                <span class="absolute top-0 right-0 w-4 h-4 bg-red-500 rounded-full border border-white text-[10px] text-white flex items-center justify-center translate-x-1/2 -translate-y-1/2">{unreadNotificationsCount}</span>
              {/if}
            </button>
            {#if showNotifications}
              <div class="absolute right-0 mt-2 w-80 bg-white border border-slate-200 shadow-xl rounded-xl z-50 overflow-hidden flex flex-col">
                <div class="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                  <h3 class="font-bold text-sm text-slate-800">Notifications</h3>
                  {#if unreadNotificationsCount > 0}
                    <button class="text-xs text-brand hover:underline font-medium" onclick={markAllAsRead}>Mark all as read</button>
                  {/if}
                </div>
                <div class="max-h-96 overflow-y-auto">
                  {#if notifications.length === 0}
                    <div class="p-4 text-center text-sm text-slate-500">No notifications</div>
                  {:else}
                    {#each notifications as notification}
                      <div class="p-4 border-b border-slate-100 hover:bg-slate-50 transition-colors {notification.isRead ? 'opacity-60' : ''}">
                        <div class="flex justify-between items-start">
                          <p class="text-sm text-slate-800 font-medium">{notification.title}</p>
                          {#if !notification.isRead}
                            <button class="text-xs text-brand shrink-0 ml-2" onclick={() => markAsRead(notification.id)}>Mark read</button>
                          {/if}
                        </div>
                        <p class="text-xs text-slate-500 mt-1">{notification.message}</p>
                      </div>
                    {/each}
                  {/if}
                </div>
              </div>
            {/if}
          </div>
          <button class="hover:text-slate-700"><Clock size={20} /></button>
          <button class="hover:text-slate-700"><CircleHelp size={20} /></button>
        </div>

        <div class="w-px h-8 bg-slate-200"></div>

        <div class="flex items-center gap-3 cursor-pointer">
          <div class="text-right">
            <p class="text-sm font-bold text-slate-900 capitalize">{auth.user?.role?.toLowerCase() || 'Guest'}</p>
          </div>
          <div class="w-10 h-10 rounded-full bg-slate-200 border border-slate-300 overflow-hidden flex items-center justify-center font-bold text-brand uppercase">
            {auth.user?.email?.[0] || 'G'}
          </div>
        </div>
      </div>

    </header>

    <!-- Page Content Area -->
    <main class="flex-1 overflow-y-auto">
      {@render children()}
    </main>

  </div>
</div>
{/if}
