<script lang="ts">
  import { onMount } from 'svelte';
  import { auth } from '$lib/auth.svelte';
  import { Loader2, Plus, X, Copy, Check } from 'lucide-svelte';
  import { api } from '$lib/api';

  let students = $state<any[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);

  // Modal state
  let showAddModal = $state(false);
  let newStudent = $state({ fullName: '', email: '', phoneNumber: '', country: '', timezone: 'UTC', enrolledCourse: '', subscriptionPlan: 'Silver', password: '' });
  let adding = $state(false);

  // Credentials Modal State
  let showCredentialsModal = $state(false);
  let generatedCredentials = $state({ email: '', password: '', fullName: '' });
  let copied = $state(false);
  let showPassword = $state(false);

  const fetchStudents = async () => {
    try {
      loading = true;
      const res = await api.get('/admin/students');
      if (!res.success) throw new Error(res.error || 'Failed to fetch students');
      students = res.data;
    } catch (err: any) {
      error = err.message;
    } finally {
      loading = false;
    }
  };

  const addStudent = async (e: Event) => {
    e.preventDefault();
    try {
      adding = true;
      const res = await api.post('/admin/students', newStudent);
      
      if (!res.success) throw new Error(res.error || 'Failed to add student');
      
      await fetchStudents();
      showAddModal = false;
      const cachedName = newStudent.fullName;
      const cachedEmail = newStudent.email;
      newStudent = { fullName: '', email: '', phoneNumber: '', country: '', timezone: 'UTC', enrolledCourse: '', subscriptionPlan: 'Silver', password: '' };
      
      generatedCredentials = { email: cachedEmail, password: res.data.temporaryPassword, fullName: cachedName };
      showCredentialsModal = true;
    } catch (err: any) {
      alert(err.message);
    } finally {
      adding = false;
    }
  };

  const copyCredentials = async () => {
    const text = `Hello ${generatedCredentials.fullName},\n\nYour Institute ERP portal account has been configured.\n\nPortal URL: http://localhost:5173/login\nEmail: ${generatedCredentials.email}\nTemporary Password: ${generatedCredentials.password}\n\nPlease log in and update your credentials upon initial access.`;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      setTimeout(() => copied = false, 2000);
    } catch (err) {
      alert("Failed to copy. Please select and copy manually.");
    }
  };

  onMount(() => {
    fetchStudents();
  });
</script>

<div class="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden relative">
  <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
    <h4 class="font-bold text-slate-900 text-sm">Students Directory</h4>
    <button onclick={() => showAddModal = true} class="px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2">
      <Plus size={14} /> Add Student
    </button>
  </div>
  
  {#if loading}
    <div class="flex items-center justify-center py-12">
      <Loader2 class="w-6 h-6 animate-spin text-slate-400" />
    </div>
  {:else if error}
    <div class="p-6 text-red-600 bg-red-50 text-sm">{error}</div>
  {:else if students.length === 0}
    <div class="p-12 text-center text-slate-500 text-sm">No students found. Click "Add Student" to create one.</div>
  {:else}
    <table class="w-full text-left border-collapse">
      <thead>
        <tr class="bg-slate-50 text-xs font-bold uppercase text-slate-600 border-b border-slate-200">
          <th class="px-6 py-3.5">Name</th>
          <th class="px-6 py-3.5">Email</th>
          <th class="px-6 py-3.5">Course & Plan</th>
          <th class="px-6 py-3.5">Country / TZ</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100 text-sm">
        {#each students as student}
          <tr class="hover:bg-slate-50/80 transition-colors">
            <td class="px-6 py-4 font-bold text-slate-900">{student.fullName}</td>
            <td class="px-6 py-4 text-slate-500">{student.email}</td>
            <td class="px-6 py-4 text-slate-700">
              {student.studentProfile?.enrolledCourse || 'N/A'}
              <span class="inline-block px-2 py-0.5 ml-2 bg-brand/10 text-brand text-[10px] font-bold rounded-full uppercase">
                {student.studentProfile?.subscriptionPlan || 'N/A'}
              </span>
            </td>
            <td class="px-6 py-4 text-slate-500">{student.studentProfile?.country || 'N/A'} ({student.studentProfile?.timezone || 'N/A'})</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

{#if showAddModal}
<div class="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
  <div class="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
    <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
      <h3 class="font-bold text-slate-900">Add New Student</h3>
      <button onclick={() => showAddModal = false} class="text-slate-400 hover:text-slate-600">
        <X size={20} />
      </button>
    </div>
    <div class="overflow-y-auto">
      <form onsubmit={addStudent} class="p-6 space-y-4">
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
          <input type="text" bind:value={newStudent.fullName} required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="e.g. Hassan Ahmed">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Login Email *</label>
          <input type="email" bind:value={newStudent.email} required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="hassan@example.com">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Password (Optional)</label>
          <input type="password" bind:value={newStudent.password} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="Leave blank to auto-generate">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Phone Number</label>
          <input type="text" bind:value={newStudent.phoneNumber} required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="+123456789">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Country</label>
          <input type="text" bind:value={newStudent.country} required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="e.g. USA">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Timezone</label>
          <select bind:value={newStudent.timezone} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand">
            <option value="UTC">UTC</option>
            <option value="America/New_York">Eastern Time (US)</option>
            <option value="Europe/London">London (UK)</option>
            <option value="Asia/Dubai">Dubai (UAE)</option>
            <option value="Asia/Karachi">Karachi (PK)</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Enrolled Course</label>
          <input type="text" bind:value={newStudent.enrolledCourse} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="e.g. Quran Memorization">
        </div>
        <div>
          <label class="block text-xs font-bold text-slate-700 mb-1">Subscription Plan</label>
          <select bind:value={newStudent.subscriptionPlan} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand">
            <option value="Silver">Silver</option>
            <option value="Gold">Gold</option>
            <option value="Premium">Premium</option>
          </select>
        </div>
        <div class="pt-2 flex justify-end gap-2 sticky bottom-0 bg-white">
          <button type="button" onclick={() => showAddModal = false} class="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 rounded-lg">Cancel</button>
          <button type="submit" disabled={adding} class="px-4 py-2 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-[#007060] disabled:opacity-50 flex items-center gap-2">
            {#if adding} <Loader2 size={16} class="animate-spin" /> {/if}
            Save Student
          </button>
        </div>
      </form>
    </div>
  </div>
</div>
{/if}

{#if showCredentialsModal}
<div class="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
  <div class="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
    <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
      <h3 class="font-bold text-emerald-600 flex items-center gap-2"><Check size={20} /> Account Successfully Created</h3>
      <button onclick={() => showCredentialsModal = false} class="text-slate-400 hover:text-slate-600">
        <X size={20} />
      </button>
    </div>
    <div class="p-6">
      <div class="flex items-center justify-between mb-4">
        <div>
          <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">Student</span>
          <h4 class="text-lg font-bold text-slate-900 mt-1">{generatedCredentials.fullName}</h4>
        </div>
      </div>
      <p class="text-sm text-slate-600 mb-4">Please securely share these credentials with the user. They will be forced to change their password upon their first login.</p>
      
      <div class="bg-slate-50 border border-slate-200 rounded-lg p-4 font-mono text-sm space-y-3 mb-4 select-all">
        <div><span class="text-slate-500 block text-xs uppercase tracking-wide font-bold mb-1">Login Email</span> <span class="font-bold text-slate-900">{generatedCredentials.email}</span></div>
        <div class="relative">
          <span class="text-slate-500 block text-xs uppercase tracking-wide font-bold mb-1">Temporary Password</span> 
          <span class="font-bold text-slate-900">{showPassword ? generatedCredentials.password : '••••••••••'}</span>
          <button onclick={() => showPassword = !showPassword} class="absolute right-0 bottom-0 text-xs text-brand hover:underline font-sans font-bold">
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
        <div><span class="text-slate-500 block text-xs uppercase tracking-wide font-bold mb-1">Portal URL</span> <span class="text-brand break-all">http://localhost:5173/login</span></div>
      </div>

      <button onclick={copyCredentials} class="w-full flex justify-center items-center gap-2 py-2.5 px-4 border border-slate-300 rounded-lg shadow-sm text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 transition-colors">
        {#if copied} <Check size={16} class="text-emerald-500" /> Copied! {:else} <Copy size={16} /> Copy Login Details {/if}
      </button>
    </div>
  </div>
</div>
{/if}
