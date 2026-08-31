<script lang="ts">
  import { onMount } from 'svelte';
  import { auth } from '$lib/auth.svelte';
  import { Loader2, Plus, X, Copy, Check } from 'lucide-svelte';
  import { api } from '$lib/api';

  let teachers = $state<any[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);

  // Modal state
  let showAddModal = $state(false);
  let newTeacher = $state({ fullName: '', email: '', specialization: '', timezone: 'UTC', notes: '', password: '' });
  let adding = $state(false);

  // Credentials Modal State
  let showCredentialsModal = $state(false);
  let generatedCredentials = $state({ email: '', password: '', fullName: '' });
  let copied = $state(false);
  let showPassword = $state(false);

  const fetchTeachers = async () => {
    try {
      loading = true;
      const res = await api.get('/admin/teachers');
      if (!res.success) throw new Error(res.error || 'Failed to fetch teachers');
      teachers = res.data;
    } catch (err: any) {
      error = err.message;
    } finally {
      loading = false;
    }
  };

  const addTeacher = async (e: Event) => {
    e.preventDefault();
    try {
      adding = true;
      const res = await api.post('/admin/teachers', newTeacher);
      
      if (!res.success) throw new Error(res.error || 'Failed to add teacher');
      
      await fetchTeachers();
      showAddModal = false;
      const cachedName = newTeacher.fullName;
      const cachedEmail = newTeacher.email;
      newTeacher = { fullName: '', email: '', specialization: '', timezone: 'UTC', notes: '', password: '' };
      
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
    fetchTeachers();
  });
</script>

<div class="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden relative">
  <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
    <h4 class="font-bold text-slate-900 text-sm">Teachers Directory</h4>
    <button onclick={() => showAddModal = true} class="px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2">
      <Plus size={14} /> Add Teacher
    </button>
  </div>
  
  {#if loading}
    <div class="flex items-center justify-center py-12">
      <Loader2 class="w-6 h-6 animate-spin text-slate-400" />
    </div>
  {:else if error}
    <div class="p-6 text-red-600 bg-red-50 text-sm">{error}</div>
  {:else if teachers.length === 0}
    <div class="p-12 text-center text-slate-500 text-sm">No teachers found. Click "Add Teacher" to create one.</div>
  {:else}
    <table class="w-full text-left border-collapse">
      <thead>
        <tr class="bg-slate-50 text-xs font-bold uppercase text-slate-600 border-b border-slate-200">
          <th class="px-6 py-3.5">Name</th>
          <th class="px-6 py-3.5">Email</th>
          <th class="px-6 py-3.5">Specialization</th>
          <th class="px-6 py-3.5">Timezone</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100 text-sm">
        {#each teachers as teacher}
          <tr class="hover:bg-slate-50/80 transition-colors">
            <td class="px-6 py-4 font-bold text-slate-900">{teacher.fullName}</td>
            <td class="px-6 py-4 text-slate-500">{teacher.email}</td>
            <td class="px-6 py-4 text-slate-700">{teacher.teacherProfile?.specialization || 'N/A'}</td>
            <td class="px-6 py-4 text-slate-500">{teacher.teacherProfile?.timezone || 'N/A'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

{#if showAddModal}
<div class="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
  <div class="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
    <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
      <h3 class="font-bold text-slate-900">Add New Teacher</h3>
      <button onclick={() => showAddModal = false} class="text-slate-400 hover:text-slate-600">
        <X size={20} />
      </button>
    </div>
    <form onsubmit={addTeacher} class="p-6 space-y-4">
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
        <input type="text" bind:value={newTeacher.fullName} required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="e.g. Dr. Ali Kazmi">
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Email</label>
        <input type="email" bind:value={newTeacher.email} required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="ali@alhadi.edu">
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Password (Optional)</label>
        <input type="password" bind:value={newTeacher.password} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="Leave blank to auto-generate">
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Specialization</label>
        <input type="text" bind:value={newTeacher.specialization} required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="e.g. Physics">
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Timezone</label>
        <select bind:value={newTeacher.timezone} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand">
          <option value="UTC">UTC</option>
          <option value="America/New_York">Eastern Time (US)</option>
          <option value="Europe/London">London (UK)</option>
          <option value="Asia/Dubai">Dubai (UAE)</option>
          <option value="Asia/Karachi">Karachi (PK)</option>
        </select>
      </div>
      <div>
        <label class="block text-xs font-bold text-slate-700 mb-1">Requirements/Notes</label>
        <textarea bind:value={newTeacher.notes} rows="2" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand" placeholder="Any special requirements..."></textarea>
      </div>
      <div class="pt-2 flex justify-end gap-2">
        <button type="button" onclick={() => showAddModal = false} class="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 rounded-lg">Cancel</button>
        <button type="submit" disabled={adding} class="px-4 py-2 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-[#007060] disabled:opacity-50 flex items-center gap-2">
          {#if adding} <Loader2 size={16} class="animate-spin" /> {/if}
          Save Teacher
        </button>
      </div>
    </form>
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
          <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">Teacher</span>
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
