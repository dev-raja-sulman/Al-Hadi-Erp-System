<script lang="ts">
  import { onMount } from 'svelte';
  import { Loader2, CalendarDays } from 'lucide-svelte';
  import { api } from '$lib/api';

  let logs = $state<any[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);

  const fetchLogs = async () => {
    try {
      loading = true;
      const res = await api.get('/admin/attendance');
      if (!res.success) throw new Error(res.error || 'Failed to fetch attendance logs');
      logs = res.data;
    } catch (err: any) {
      error = err.message;
    } finally {
      loading = false;
    }
  };

  onMount(() => {
    fetchLogs();
  });
</script>

<div class="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden relative max-w-5xl mx-auto mt-8">
  <div class="px-6 py-4 border-b border-slate-100 flex items-center gap-3">
    <div class="w-10 h-10 rounded-lg bg-brand/10 text-brand flex items-center justify-center">
      <CalendarDays size={20} />
    </div>
    <div>
      <h4 class="font-bold text-slate-900">Attendance Logs</h4>
      <p class="text-xs text-slate-500">Recent student attendance records</p>
    </div>
  </div>
  
  {#if loading}
    <div class="flex items-center justify-center py-12">
      <Loader2 class="w-6 h-6 animate-spin text-slate-400" />
    </div>
  {:else if error}
    <div class="p-6 text-red-600 bg-red-50 text-sm">{error}</div>
  {:else if logs.length === 0}
    <div class="p-12 text-center text-slate-500 text-sm">No attendance records found.</div>
  {:else}
    <div class="overflow-x-auto">
      <table class="w-full text-left border-collapse min-w-[600px]">
        <thead>
          <tr class="bg-slate-50 text-xs font-bold uppercase text-slate-600 border-b border-slate-200">
            <th class="px-6 py-3.5">Student</th>
            <th class="px-6 py-3.5">Class / Subject</th>
            <th class="px-6 py-3.5">Teacher</th>
            <th class="px-6 py-3.5">Date & Time</th>
            <th class="px-6 py-3.5">Status</th>
            <th class="px-6 py-3.5">Duration</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-sm">
          {#each logs as log}
            <tr class="hover:bg-slate-50/80 transition-colors">
              <td class="px-6 py-4 font-bold text-slate-900">{log.student.user.fullName}</td>
              <td class="px-6 py-4 text-slate-700">{log.classSession.subject || 'N/A'}</td>
              <td class="px-6 py-4 text-slate-600">{log.classSession.teacher.user.fullName}</td>
              <td class="px-6 py-4 text-slate-500">
                {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(log.classSession.scheduledStartTime))}
              </td>
              <td class="px-6 py-4">
                {#if log.attendance === 'PRESENT'}
                  <span class="px-2 py-1 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full uppercase">Present</span>
                {:else if log.attendance === 'ABSENT'}
                  <span class="px-2 py-1 bg-rose-100 text-rose-800 text-[10px] font-bold rounded-full uppercase">Absent</span>
                {:else}
                  <span class="px-2 py-1 bg-slate-100 text-slate-800 text-[10px] font-bold rounded-full uppercase">{log.attendance}</span>
                {/if}
              </td>
              <td class="px-6 py-4 text-slate-500">{log.durationMinutes} min</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>
