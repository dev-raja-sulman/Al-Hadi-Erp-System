<script lang="ts">
  import { onMount } from 'svelte';
  import { auth } from '$lib/auth.svelte';
  import { Loader2 } from 'lucide-svelte';
  import { fromZonedTime, format } from 'date-fns-tz';
  import { api } from '$lib/api';

  let teachers = $state<any[]>([]);
  let students = $state<any[]>([]);
  let classes = $state<any[]>([]);
  
  let loading = $state(true);
  let submitting = $state(false);
  let error = $state<string | null>(null);
  let successMsg = $state<string | null>(null);

  // Form State
  let classTitle = $state('');
  let teacherId = $state('');
  let selectedStudentIds = $state<string[]>([]);
  let startDate = $state('');
  let startTime = $state('');
  let duration = $state(60);
  let googleMeetLink = $state('');
  let subject = $state('');

  const fetchData = async () => {
    try {
      loading = true;
      const [tRes, sRes, cRes] = await Promise.all([
        api.get('/admin/teachers'),
        api.get('/admin/students'),
        api.get('/admin/classes')
      ]);
      
      teachers = tRes.data || [];
      students = sRes.data || [];
      classes = cRes.data || [];
    } catch (err: any) {
      error = err.message;
    } finally {
      loading = false;
    }
  };

  const scheduleClass = async (e: Event) => {
    e.preventDefault();
    error = null;
    successMsg = null;
    
    if (selectedStudentIds.length === 0) {
      error = "Please select at least one student.";
      return;
    }

    try {
      submitting = true;
      
      // Convert PKT input to UTC for backend
      const timezone = 'Asia/Karachi';
      const datetimeString = `${startDate}T${startTime}:00`;
      const scheduledStartTime = fromZonedTime(datetimeString, timezone);
      const scheduledEndTime = new Date(scheduledStartTime.getTime() + duration * 60000);

      // Local conflict validation
      const teacherProfileId = teachers.find(t => t.id === teacherId)?.teacherProfile?.id;
      
      const hasConflict = classes.some(c => {
        if (c.teacherId !== teacherProfileId) return false;
        if (c.status === 'CANCELLED') return false;
        const cStart = new Date(c.scheduledStartTime);
        const cEnd = new Date(c.scheduledEndTime);
        return scheduledStartTime < cEnd && scheduledEndTime > cStart;
      });

      if (hasConflict) {
        throw new Error("Conflict: This teacher already has a class scheduled during this time.");
      }

      const res = await api.post('/admin/classes/group', {
          title: classTitle,
          teacherId: teacherProfileId,
          studentIds: students.filter(s => selectedStudentIds.includes(s.id)).map(s => s.studentProfile.id),
          scheduledStartTime: scheduledStartTime.toISOString(),
          scheduledEndTime: scheduledEndTime.toISOString(),
          googleMeetLink,
          subject
      });

      if (!res.success) throw new Error(res.error || 'Failed to schedule class');
      
      successMsg = "Class scheduled successfully!";
      // Reset form
      classTitle = '';
      startDate = '';
      startTime = '';
      googleMeetLink = '';
      subject = '';
      selectedStudentIds = [];
      
      await fetchData();
    } catch (err: any) {
      error = err.message;
    } finally {
      submitting = false;
    }
  };

  onMount(() => {
    fetchData();
  });

  function formatLocal(utcString: string) {
    const d = new Date(utcString);
    return new Intl.DateTimeFormat('en-US', { 
      weekday: 'short', month: 'short', day: 'numeric', 
      hour: 'numeric', minute: 'numeric', 
      timeZone: 'Asia/Karachi'
    }).format(d);
  }

  function toggleStudent(id: string) {
    if (selectedStudentIds.includes(id)) {
      selectedStudentIds = selectedStudentIds.filter(s => s !== id);
    } else {
      selectedStudentIds = [...selectedStudentIds, id];
    }
  }
</script>

{#if loading}
  <div class="flex items-center justify-center py-20">
    <Loader2 class="w-8 h-8 animate-spin text-brand" />
  </div>
{:else}
  <div class="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
    <h3 class="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
      Schedule a New Class (Input in PKT - UTC+5)
    </h3>

    {#if error}
      <div class="p-4 bg-red-50 text-red-700 rounded-lg text-sm font-medium">{error}</div>
    {/if}
    {#if successMsg}
      <div class="p-4 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-medium">{successMsg}</div>
    {/if}

    <form onsubmit={scheduleClass} class="space-y-6">
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Class Title *</label>
          <input type="text" bind:value={classTitle} required class="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Teacher *</label>
          <select bind:value={teacherId} required class="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none">
            <option value="">Select Instructor...</option>
            {#each teachers as teacher}
              <option value={teacher.id}>{teacher.fullName}</option>
            {/each}
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Subject</label>
          <input type="text" bind:value={subject} class="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none" placeholder="e.g. Fiqh" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Start Date (PKT) *</label>
          <input type="date" bind:value={startDate} required class="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Start Time (PKT) *</label>
          <input type="time" bind:value={startTime} required class="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none" />
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Meet Link (Optional)</label>
          <input type="url" bind:value={googleMeetLink} class="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none" placeholder="https://meet.google.com/..." />
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Assign Students *</label>
        <div class="border border-slate-200 rounded-xl max-h-48 overflow-y-auto p-4 grid grid-cols-2 gap-2 bg-slate-50">
          {#each students as student}
            <label class="flex items-center gap-2 cursor-pointer bg-white p-2 rounded border border-slate-200">
              <input type="checkbox" checked={selectedStudentIds.includes(student.id)} onchange={() => toggleStudent(student.id)} class="rounded border-slate-300 text-brand focus:ring-brand" />
              <span class="text-sm font-medium text-slate-700">{student.fullName}</span>
            </label>
          {/each}
        </div>
      </div>

      <div class="flex justify-end">
        <button type="submit" disabled={submitting} class="h-11 px-6 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition-all flex items-center gap-2 disabled:opacity-50">
          {#if submitting} <Loader2 size={16} class="animate-spin" /> {/if}
          Schedule Class
        </button>
      </div>
    </form>
  </div>

  <div class="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden mt-6">
    <div class="px-6 py-4 border-b border-slate-100">
      <h4 class="font-bold text-slate-900 text-sm">Scheduled Classes Roster</h4>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full text-left border-collapse min-w-[800px]">
        <thead>
          <tr class="bg-slate-50 text-xs font-bold uppercase text-slate-600 border-b border-slate-200">
            <th class="px-6 py-3.5">Class Title</th>
            <th class="px-6 py-3.5">Teacher</th>
            <th class="px-6 py-3.5">Students</th>
            <th class="px-6 py-3.5">Local Time</th>
            <th class="px-6 py-3.5">Status</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-sm">
          {#each classes as cls}
            <tr class="hover:bg-slate-50/80 transition-colors">
              <td class="px-6 py-4 font-bold text-slate-900">{cls.title}</td>
              <td class="px-6 py-4 text-slate-700">{cls.teacher?.user?.fullName || 'Unknown'}</td>
              <td class="px-6 py-4 text-slate-700">{cls.students?.length || 0}</td>
              <td class="px-6 py-4 font-semibold text-emerald-700">
                {formatLocal(cls.scheduledStartTime)}
              </td>
              <td class="px-6 py-4">
                <span class="px-3 py-1 rounded-full text-xs font-bold {cls.status === 'COMPLETED' ? 'bg-indigo-100 text-indigo-700' : cls.status === 'MISSED' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'} border border-slate-200">
                  {cls.status}
                </span>
              </td>
            </tr>
          {/each}
          {#if classes.length === 0}
            <tr><td colspan="5" class="px-6 py-8 text-center text-slate-500">No classes found.</td></tr>
          {/if}
        </tbody>
      </table>
    </div>
  </div>
{/if}
