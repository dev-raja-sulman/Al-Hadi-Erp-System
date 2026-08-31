<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '$lib/api';
  import { FileVideo, Search, Calendar, User, ExternalLink } from 'lucide-svelte';
  import { format } from 'date-fns';

  let recordings = $state<any[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);

  // Filters
  let teacherId = $state('');
  let studentId = $state('');
  let dateFrom = $state('');
  let dateTo = $state('');

  let teachers = $state<any[]>([]);
  let students = $state<any[]>([]);

  const fetchFilters = async () => {
    const [tRes, sRes] = await Promise.all([
      api.get('/admin/teachers'),
      api.get('/admin/students')
    ]);
    teachers = tRes.data || [];
    students = sRes.data || [];
  };

  const fetchRecordings = async () => {
    loading = true;
    error = null;
    try {
      let query = new URLSearchParams();
      if (teacherId) query.append('teacher_id', teacherId);
      if (studentId) query.append('student_id', studentId);
      if (dateFrom) query.append('date_from', dateFrom);
      if (dateTo) query.append('date_to', dateTo);

      const res = await api.get('/admin/recordings?' + query.toString());
      if (!res.success) throw new Error(res.error || 'Failed to fetch recordings');
      recordings = res.data || [];
    } catch (err: any) {
      error = err.message;
    } finally {
      loading = false;
    }
  };

  const viewRecording = async (id: string) => {
    try {
      const res = await api.get('/recordings/' + id + '/access');
      if (!res.success) throw new Error(res.error || 'Failed to get access URL');
      window.open(res.data.url, '_blank');
    } catch (err: any) {
      alert(err.message);
    }
  };

  onMount(async () => {
    await fetchFilters();
    await fetchRecordings();
  });
</script>

<div class="p-8 max-w-7xl mx-auto">
  <div class="mb-8">
    <h1 class="text-2xl font-bold text-slate-900">Recordings & Attendance Logs</h1>
    <p class="text-slate-500 text-sm mt-1">Review class recordings and logs.</p>
  </div>

  <div class="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6 flex flex-wrap gap-4 items-end">
    <div class="flex-1 min-w-[200px]">
      <label class="block text-xs font-bold text-slate-700 mb-1"><User size={12} class="inline mr-1"/> Teacher</label>
      <select bind:value={teacherId} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand">
        <option value="">All Teachers</option>
        {#each teachers as t}
          <option value={t.id}>{t.fullName}</option>
        {/each}
      </select>
    </div>
    <div class="flex-1 min-w-[200px]">
      <label class="block text-xs font-bold text-slate-700 mb-1"><User size={12} class="inline mr-1"/> Student</label>
      <select bind:value={studentId} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand">
        <option value="">All Students</option>
        {#each students as s}
          <option value={s.id}>{s.fullName}</option>
        {/each}
      </select>
    </div>
    <div class="flex-1 min-w-[150px]">
      <label class="block text-xs font-bold text-slate-700 mb-1"><Calendar size={12} class="inline mr-1"/> Date From</label>
      <input type="date" bind:value={dateFrom} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand" />
    </div>
    <div class="flex-1 min-w-[150px]">
      <label class="block text-xs font-bold text-slate-700 mb-1"><Calendar size={12} class="inline mr-1"/> Date To</label>
      <input type="date" bind:value={dateTo} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand" />
    </div>
    <button onclick={fetchRecordings} class="px-6 py-2 bg-slate-900 text-white rounded-lg text-sm font-medium hover:bg-slate-800 transition-colors flex items-center gap-2">
      <Search size={16} /> Filter
    </button>
  </div>

  <div class="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
    {#if loading}
      <div class="p-8 text-center text-slate-500">Loading recordings...</div>
    {:else if error}
      <div class="p-8 text-center text-red-500">{error}</div>
    {:else}
      <table class="w-full text-left border-collapse">
        <thead>
          <tr class="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 font-bold">
            <th class="p-4">Class Subject</th>
            <th class="p-4">Teacher</th>
            <th class="p-4">Date</th>
            <th class="p-4">Duration</th>
            <th class="p-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-sm">
          {#each recordings as rec}
            <tr class="hover:bg-slate-50 transition-colors">
              <td class="p-4 font-medium text-slate-900">{rec.classSession.subject || 'N/A'}</td>
              <td class="p-4 text-slate-600">{rec.classSession.teacherProfile.user.fullName}</td>
              <td class="p-4 text-slate-600">{format(new Date(rec.createdAt), 'MMM d, yyyy - h:mm a')}</td>
              <td class="p-4 text-slate-600">{rec.durationMinutes ? rec.durationMinutes + ' min' : 'N/A'}</td>
              <td class="p-4 text-right">
                <button onclick={() => viewRecording(rec.id)} class="text-brand hover:text-[#007060] font-medium flex items-center justify-end gap-1 ml-auto">
                  <FileVideo size={16} /> Watch <ExternalLink size={12} class="ml-1" />
                </button>
              </td>
            </tr>
          {:else}
            <tr>
              <td colspan="5" class="p-8 text-center text-slate-500">
                <div class="flex flex-col items-center gap-3">
                  <FileVideo size={48} class="text-slate-300" />
                  <p>No recordings found matching your filters.</p>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</div>
