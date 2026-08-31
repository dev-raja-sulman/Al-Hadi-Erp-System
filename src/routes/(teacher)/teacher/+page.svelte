<script lang="ts">
  import { onMount } from 'svelte';
  import { getLocalTimezone } from '$lib/utils/timezone';
  import { auth } from '$lib/auth.svelte';
  import { Users, CheckSquare, TrendingUp, Video, StopCircle, Clock, Loader2 } from 'lucide-svelte';
  
  import { api } from '$lib/api';

  let classes = $state<any[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let localTz = $state('');

  onMount(() => {
    localTz = getLocalTimezone();
    fetchClasses();
  });

  const fetchClasses = async () => {
    try {
      loading = true;
      const res = await api.get('/teacher/classes/today');
      if (!res.success) throw new Error(res.error || 'Failed to fetch classes');
      classes = res.data;
    } catch (err: any) {
      error = err.message;
    } finally {
      loading = false;
    }
  };

  const startClass = async (id: string) => {
    try {
      const res = await api.post(`/teacher/classes/${id}/start`, {});
      if (!res.success) throw new Error(res.error || 'Failed to start class');
      await fetchClasses();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const endClass = async (id: string) => {
    try {
      const res = await api.patch(`/teacher/classes/${id}/complete`, {});
      if (!res.success) throw new Error(res.error || 'Failed to end class');
      await fetchClasses();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const formatTimeOnly = (d: string | Date) => {
    if (typeof window === 'undefined') return '...';
    try {
      return new Intl.DateTimeFormat('en-US', { timeStyle: 'short' }).format(new Date(d));
    } catch { return '...'; }
  };

  const getInitials = (title: string) => {
    return title.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();
  };

  const getBadgeColor = (title: string) => {
    const colors = ['bg-blue-400', 'bg-amber-600', 'bg-emerald-600', 'bg-purple-500'];
    const idx = title.length % colors.length;
    return colors[idx];
  };
</script>

<div class="space-y-6 max-w-7xl mx-auto p-4 md:p-8">
  <div class="mb-8">
    <h1 class="text-3xl font-bold text-slate-900 tracking-tight">Dashboard</h1>
    <p class="text-slate-500 mt-1">Welcome back. Here is your overview for today.</p>
  </div>

  <div class="grid lg:grid-cols-3 gap-6">
    
    <!-- Classes List (Left/Main) -->
    <div class="lg:col-span-2 bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
      <div class="flex justify-between items-center mb-6">
        <h3 class="text-lg font-bold text-slate-900">Today's Classes</h3>
        <span class="px-3 py-1 bg-slate-100 text-brand text-xs font-bold rounded-full">{classes.length} Scheduled</span>
      </div>

      {#if loading}
        <div class="flex justify-center py-12"><Loader2 class="animate-spin text-slate-400 w-8 h-8" /></div>
      {:else if error}
        <div class="p-6 text-red-600 bg-red-50 text-sm rounded-xl">{error}</div>
      {:else}
        <div class="space-y-4">
          {#each classes as cls}
            <div class="bg-slate-50/50 border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-colors hover:bg-slate-50">
              
              <div class="flex items-center gap-4">
                <div class="{getBadgeColor(cls.title)} w-12 h-12 rounded-full text-white flex items-center justify-center font-bold text-lg shadow-sm shrink-0">
                  {getInitials(cls.title)}
                </div>
                <div>
                  <h4 class="font-bold text-slate-900">{cls.title}</h4>
                  <p class="text-sm text-slate-500 mt-0.5">
                    Students: {cls.students?.length || 0} registered
                  </p>
                  <div class="flex items-center gap-2 mt-2 text-xs font-semibold text-slate-600">
                    <Clock class="w-3.5 h-3.5" />
                    <span>{formatTimeOnly(cls.scheduledStartTime)} - {formatTimeOnly(cls.scheduledEndTime)}</span>
                    <span class="text-slate-400">({localTz.split('/')[1] || localTz})</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2 w-full md:w-auto">
                {#if cls.googleMeetLink && (cls.status === 'SCHEDULED' || cls.status === 'LIVE')}
                  <a href={cls.googleMeetLink} target="_blank" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm">
                    <Video size={16} /> Join Meet
                  </a>
                {/if}

                {#if cls.status === 'SCHEDULED'}
                  <button onclick={() => startClass(cls.id)} class="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap">
                    Start Class
                  </button>
                {:else if cls.status === 'LIVE'}
                  <button onclick={() => endClass(cls.id)} class="w-full bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-lg font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap">
                    <StopCircle size={16} /> End Class
                  </button>
                {:else if cls.status === 'COMPLETED'}
                  <button disabled class="w-full bg-slate-100 text-slate-400 px-4 py-2.5 rounded-lg font-bold text-sm border border-slate-200 cursor-not-allowed whitespace-nowrap">
                    Completed
                  </button>
                {/if}
              </div>

            </div>
          {/each}
          {#if classes.length === 0}
            <div class="text-center py-8 text-slate-500 font-medium">No classes scheduled for today.</div>
          {/if}
        </div>
      {/if}
    </div>

    <!-- Stats Sidebar -->
    <div class="space-y-6">
      <div class="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 flex items-start gap-4">
        <div class="bg-blue-50 text-blue-600 w-12 h-12 rounded-xl flex items-center justify-center shrink-0">
          <Users size={24} />
        </div>
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-slate-500">Total Students</p>
          <p class="text-3xl font-extrabold text-slate-900 mt-1">142</p>
          <p class="text-xs font-semibold text-brand mt-2 flex items-center gap-1">
            <TrendingUp size={12} /> +5% this month
          </p>
        </div>
      </div>

      <div class="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 flex items-start gap-4">
        <div class="bg-blue-50 text-blue-600 w-12 h-12 rounded-xl flex items-center justify-center shrink-0">
          <CheckSquare size={24} />
        </div>
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-slate-500">Assignments Graded</p>
          <p class="text-3xl font-extrabold text-slate-900 mt-1">89%</p>
          <p class="text-xs font-medium text-slate-500 mt-2">
            12 pending
          </p>
        </div>
      </div>
    </div>

  </div>
</div>
