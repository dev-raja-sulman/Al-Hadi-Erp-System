<script lang="ts">
  import { Users, UserSquare, PlayCircle, CheckCircle2, AlertCircle, Download, ArrowUp, UserPlus, CheckCircle, AlertTriangle, Loader2 } from 'lucide-svelte';
  import { onMount } from 'svelte';
  import { auth } from '$lib/auth.svelte';
  import { formatDistanceToNow } from 'date-fns';

  import { api } from '$lib/api';

  let loading = $state(true);
  let error = $state<string | null>(null);
  
  let statsData = $state({
    totalTeachers: 0,
    totalStudents: 0,
    activeClasses: 0,
    completedClasses: 0,
    missedClasses: 0
  });

  let activities = $state<any[]>([]);
  let chartBars = $state<number[]>([40, 65, 80, 50, 75, 45, 90]);

  onMount(async () => {
    if (!auth.token) return;
    try {
      loading = true;
      
      const [statsRes, activityRes] = await Promise.all([
        api.get('/admin/dashboard/stats'),
        api.get('/admin/dashboard/activity-feed')
      ]);

      if (!statsRes.success) throw new Error(statsRes.error || 'Failed to fetch stats');
      if (!activityRes.success) throw new Error(activityRes.error || 'Failed to fetch activities');

      statsData = statsRes.data;
      activities = activityRes.data;
    } catch (err: any) {
      error = err.message;
    } finally {
      loading = false;
    }
  });

  let stats = $derived([
    { title: 'Total Teachers', value: statsData.totalTeachers, icon: Users, color: 'text-cyan-700', bg: 'bg-cyan-50' },
    { title: 'Total Students', value: statsData.totalStudents, icon: UserSquare, color: 'text-blue-700', bg: 'bg-blue-50' },
    { title: 'Active Classes', value: statsData.activeClasses, icon: PlayCircle, color: 'text-brand', bg: 'bg-teal-50' },
    { title: 'Completed', value: statsData.completedClasses, icon: CheckCircle2, color: 'text-indigo-700', bg: 'bg-indigo-50' },
    { title: 'Missed Classes', value: statsData.missedClasses, icon: AlertCircle, color: 'text-red-700', bg: 'bg-red-50' }
  ]);

</script>

<div class="space-y-6 max-w-7xl mx-auto p-4 md:p-8">
  <!-- Header -->
  <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
    <div>
      <h1 class="text-3xl font-bold text-slate-900 tracking-tight">Dashboard Overview</h1>
      <p class="text-slate-500 mt-1">Welcome back. Here's what's happening today.</p>
    </div>
    <button class="bg-brand hover:bg-[#007060] text-white px-4 py-2 rounded-lg font-semibold text-sm flex items-center gap-2 transition-colors shadow-sm">
      <Download size={16} />
      Export Report
    </button>
  </div>

  {#if loading}
    <div class="flex items-center justify-center h-64">
      <Loader2 class="w-8 h-8 animate-spin text-brand" />
    </div>
  {:else if error}
    <div class="bg-red-50 text-red-700 p-4 rounded-lg">
      Error loading dashboard: {error}
    </div>
  {:else}
    <!-- Stats Grid -->
    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
      {#each stats as stat}
        <div class="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between h-36">
          <div class="flex items-center gap-3">
            <div class="{stat.bg} w-10 h-10 rounded-xl flex items-center justify-center">
              <svelte:component this={stat.icon} size={20} class={stat.color} />
            </div>
            <p class="text-xs font-semibold text-slate-500 uppercase tracking-wide leading-tight w-20">{stat.title}</p>
          </div>
          <div class="mt-4 flex items-end justify-between">
            <span class="text-3xl font-extrabold text-slate-900">{stat.value}</span>
          </div>
        </div>
      {/each}
    </div>

    <div class="grid lg:grid-cols-3 gap-6">
      <!-- Chart Area -->
      <div class="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div class="flex justify-between items-center mb-8">
          <h3 class="text-lg font-bold text-slate-900">Classes Over Time</h3>
          <button class="px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 flex items-center gap-2">
            Weekly View
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
          </button>
        </div>
        
        <div class="h-64 border border-dashed border-slate-300 rounded-xl flex items-end justify-around p-4 relative group">
          <div class="absolute inset-0 flex items-center justify-center pointer-events-none">
             <span class="bg-white/90 px-4 py-2 rounded-full border border-slate-200 text-sm font-semibold text-slate-600 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity">Chart Coming Soon</span>
          </div>
          {#each chartBars as height}
            <div class="w-12 bg-teal-100 rounded-t-sm relative group/bar">
              <div class="absolute top-0 w-full h-1 bg-brand rounded-t-sm"></div>
              <div style="height: {height}%" class="w-full bg-teal-100/50"></div>
            </div>
          {/each}
        </div>
      </div>

      <!-- Recent Activity -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <div class="flex justify-between items-center mb-6">
          <h3 class="text-lg font-bold text-slate-900">Recent Activity</h3>
        </div>

        <div class="relative space-y-8 before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-200 before:to-transparent max-h-96 overflow-y-auto">
          {#if activities.length === 0}
            <p class="text-sm text-slate-500 text-center py-4">No recent activity.</p>
          {:else}
            {#each activities as activity}
              <div class="relative flex items-start gap-4">
                <div class="{activity.type.includes('TEACHER') || activity.type.includes('STUDENT') ? 'bg-blue-100 text-blue-600' : activity.type.includes('COMPLETED') ? 'bg-teal-100 text-brand' : 'bg-red-100 text-red-600'} w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-4 border-white z-10 shadow-sm">
                  {#if activity.type.includes('TEACHER') || activity.type.includes('STUDENT')}
                    <UserPlus size={16} />
                  {:else if activity.type.includes('COMPLETED')}
                    <CheckCircle size={16} />
                  {:else}
                    <AlertTriangle size={16} />
                  {/if}
                </div>
                <div class="flex flex-col pt-1">
                  <p class="text-sm font-semibold text-slate-800 leading-snug">{activity.description}</p>
                  <p class="text-xs font-medium text-slate-500 mt-1">{formatDistanceToNow(new Date(activity.timestamp))} ago</p>
                </div>
              </div>
            {/each}
          {/if}
        </div>
      </div>
    </div>
  {/if}
</div>
