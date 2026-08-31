<script lang="ts">
  import { onMount } from 'svelte';
  import { getLocalTimezone } from '$lib/utils/timezone';
  import { auth } from '$lib/auth.svelte';
  import { api } from '$lib/api';
  import { BellRing, MoreHorizontal, MapPin, MonitorPlay, AlertTriangle, Video, Loader2 } from 'lucide-svelte';
  
  let classes = $state<any[]>([]);
  let studentProfile = $state<any>(null);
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
      const res = await api.get('/student/classes/today');
      if (!res.success) throw new Error(res.error || 'Failed to fetch classes');
      classes = res.data;
    } catch (err: any) {
      error = err.message;
    } finally {
      loading = false;
    }
  };

  const joinClass = async (classSessionId: string, meetLink: string) => {
    try {
      const res = await api.post(`/student/classes/${classSessionId}/join`, {});
      if (!res.success) throw new Error(res.error || 'Failed to join class');
      
      await fetchClasses();
      
      // Auto open link
      if (meetLink) {
        window.open(meetLink, '_blank');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Find the first scheduled or live class for the hero card
  let nextClass = $derived(classes.find(c => c.classSession.status === 'SCHEDULED' || c.classSession.status === 'LIVE'));
  let otherClasses = $derived(classes.filter(c => c !== nextClass));

  // Time formatter helpers
  const formatTimeOnly = (d: string | Date) => {
    if (typeof window === 'undefined') return '...';
    try {
      return new Intl.DateTimeFormat('en-US', { timeStyle: 'short' }).format(new Date(d));
    } catch { return '...'; }
  };
</script>

<div class="space-y-6 max-w-5xl mx-auto p-4 md:p-8">
  
  <div class="mb-8">
    <h1 class="text-3xl font-bold text-slate-900 tracking-tight">Welcome back</h1>
    <p class="text-slate-500 mt-1">Here's what's happening with your classes today.</p>
  </div>

  {#if loading}
    <div class="flex justify-center py-12"><Loader2 class="animate-spin text-brand w-8 h-8" /></div>
  {:else if error}
    <div class="p-6 text-red-600 bg-red-50 text-sm rounded-xl">{error}</div>
  {:else}
    <div class="grid lg:grid-cols-3 gap-6">
      <!-- Hero Card -->
      {#if nextClass}
        <div class="lg:col-span-2 bg-[#0a6c60] text-white rounded-2xl p-8 relative overflow-hidden flex flex-col justify-between min-h-[280px] shadow-lg">
          <div>
            <span class="inline-flex items-center gap-2 bg-white/20 px-3 py-1.5 rounded-full text-xs font-semibold backdrop-blur-sm">
              <BellRing size={14} /> Starting Soon
            </span>
            <h2 class="text-3xl font-extrabold mt-6">{nextClass.classSession.title}</h2>
            <p class="text-teal-100 font-medium mt-2 flex items-center gap-2">
              <span class="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[10px]">👤</span>
              {nextClass.classSession.teacher?.user?.fullName || 'Teacher'}
            </p>
          </div>

          <div class="flex items-end justify-between mt-12">
            <div>
              <p class="text-teal-100 text-xs font-semibold uppercase tracking-wider mb-2">Starts in</p>
              <div class="flex items-center gap-4 text-3xl font-bold font-mono tracking-tight">
                <div class="flex flex-col items-center">
                  <span>00</span>
                  <span class="text-[10px] text-teal-200 mt-1 uppercase font-sans">HRS</span>
                </div>
                <span class="text-teal-300 pb-5">:</span>
                <div class="flex flex-col items-center">
                  <span>14</span>
                  <span class="text-[10px] text-teal-200 mt-1 uppercase font-sans">MIN</span>
                </div>
                <span class="text-teal-300 pb-5">:</span>
                <div class="flex flex-col items-center">
                  <span>59</span>
                  <span class="text-[10px] text-teal-200 mt-1 uppercase font-sans">SEC</span>
                </div>
              </div>
            </div>
            
            <div class="flex items-center gap-6">
              <div class="text-right hidden sm:block">
                <p class="font-bold text-lg">{formatTimeOnly(nextClass.classSession.scheduledStartTime)}</p>
                <p class="text-xs text-teal-200">Your Local Time ({localTz.split('/')[1] || localTz})</p>
              </div>
              
              <!-- Join Button -->
              {#if nextClass.classSession.status === 'LIVE' && nextClass.attendance !== 'PRESENT'}
                <button onclick={() => joinClass(nextClass.classSession.id, nextClass.classSession.googleMeetLink)} class="bg-white text-teal-900 px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-slate-100 transition-colors shadow-sm">
                  <Video size={18} /> Join Meeting
                </button>
              {:else if nextClass.classSession.status === 'LIVE' && nextClass.attendance === 'PRESENT'}
                <a href={nextClass.classSession.googleMeetLink || '#'} target="_blank" class="bg-teal-800 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-colors border border-teal-600 hover:bg-teal-700">
                  <Video size={18} /> Go to Meet
                </a>
              {:else}
                <button disabled class="bg-white/20 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 opacity-50 cursor-not-allowed">
                  <Video size={18} /> Wait for Teacher
                </button>
              {/if}
            </div>
          </div>
        </div>
      {:else}
        <div class="lg:col-span-2 bg-[#0a6c60] text-white rounded-2xl p-8 flex items-center justify-center min-h-[280px]">
          <p class="font-medium text-teal-100">No upcoming classes today.</p>
        </div>
      {/if}

      <!-- Quick Progress Card -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col justify-between">
        <div>
          <div class="flex justify-between items-center mb-6">
            <h3 class="text-lg font-bold text-slate-900">Quick Progress</h3>
            <button class="text-slate-400 hover:text-slate-600"><MoreHorizontal size={20}/></button>
          </div>

          <div class="space-y-6">
            <div>
              <div class="flex justify-between text-sm font-semibold mb-2">
                <span class="text-slate-600">Overall Attendance</span>
                <span class="text-slate-900">92%</span>
              </div>
              <div class="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div class="h-full bg-brand w-[92%] rounded-full"></div>
              </div>
            </div>
            <div>
              <div class="flex justify-between text-sm font-semibold mb-2">
                <span class="text-slate-600">Assignments Completed</span>
                <span class="text-slate-900">24/28</span>
              </div>
              <div class="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div class="h-full bg-blue-600 w-[85%] rounded-full"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="mt-8 flex items-start gap-3 bg-red-50 p-4 rounded-xl border border-red-100">
          <div class="text-red-500 bg-red-100 p-1.5 rounded-full shrink-0">
            <AlertTriangle size={16} />
          </div>
          <div>
            <p class="text-sm font-bold text-red-900 leading-none mb-1">1 Assignment Due Soon</p>
            <button class="text-xs font-semibold text-brand hover:underline">View Details</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Upcoming Classes List -->
    <div class="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden mt-8">
      <div class="px-6 py-5 flex items-center justify-between border-b border-slate-100">
        <h3 class="text-lg font-bold text-slate-900">Upcoming Classes</h3>
        <button class="text-sm font-bold text-brand hover:underline">View Full Schedule</button>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm border-collapse min-w-[700px]">
          <thead>
            <tr class="bg-slate-50 border-b border-slate-100 text-xs uppercase tracking-wider font-bold text-slate-500">
              <th class="px-6 py-4 font-bold">Time</th>
              <th class="px-6 py-4 font-bold">Subject & Teacher</th>
              <th class="px-6 py-4 font-bold">Location</th>
              <th class="px-6 py-4 font-bold">Status</th>
              <th class="px-6 py-4 font-bold text-right">Action</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            {#each otherClasses as cls}
              <tr class="hover:bg-slate-50/50 transition-colors">
                <td class="px-6 py-4">
                  <p class="font-bold text-slate-900">{formatTimeOnly(cls.classSession.scheduledStartTime)}</p>
                  <p class="text-xs text-slate-500 font-medium mt-1">1h</p>
                </td>
                <td class="px-6 py-4">
                  <p class="font-bold text-slate-900">{cls.classSession.title}</p>
                  <p class="text-sm text-slate-500 mt-1">{cls.classSession.teacher?.user?.fullName}</p>
                </td>
                <td class="px-6 py-4 text-slate-600 flex items-center gap-2 h-full py-6">
                  {#if cls.classSession.googleMeetLink}
                    <MonitorPlay size={16} class="text-slate-400" /> Online (Meet)
                  {:else}
                    <MonitorPlay size={16} class="text-slate-400" /> Online
                  {/if}
                </td>
                <td class="px-6 py-4">
                  <span class="px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                    {cls.classSession.status}
                  </span>
                </td>
                <td class="px-6 py-4 text-right">
                  {#if cls.classSession.status === 'LIVE' && cls.attendance !== 'PRESENT'}
                    <button onclick={() => joinClass(cls.classSession.id, cls.classSession.googleMeetLink)} class="text-brand font-bold text-sm hover:underline">Join</button>
                  {:else if cls.classSession.status === 'LIVE' && cls.attendance === 'PRESENT'}
                    <a href={cls.classSession.googleMeetLink || '#'} target="_blank" class="text-brand font-bold text-sm hover:underline">Go to Meet</a>
                  {/if}
                </td>
              </tr>
            {/each}
            {#if otherClasses.length === 0}
               <tr><td colspan="5" class="px-6 py-8 text-center text-slate-500">No other classes scheduled.</td></tr>
            {/if}
          </tbody>
        </table>
      </div>
    </div>
  {/if}
</div>
