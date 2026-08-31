<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { Settings, Save, Building2, BookOpen, Clock, ShieldCheck, Loader2, Plus, Trash2 } from 'lucide-svelte';

  let activeTab = $state('profile');
  let loading = $state(true);
  let saving = $state(false);
  let error = $state<string | null>(null);
  let toast = $state<{ message: string, type: 'success' | 'error' } | null>(null);

  let systemSettings = $state<any>(null);
  let courses = $state<any[]>([]);
  let plans = $state<any[]>([]);

  // Security tab state
  let currentPassword = $state('');
  let newPassword = $state('');
  let confirmPassword = $state('');

  let newCourse = $state({ name: '', description: '' });
  let addingCourse = $state(false);

  const fetchAllSettings = async () => {
    loading = true;
    error = null;
    try {
      const [settingsRes, coursesRes, plansRes] = await Promise.all([
        api.get('/admin/settings'),
        api.get('/admin/courses'),
        api.get('/admin/plans')
      ]);
      if (settingsRes.success) systemSettings = settingsRes.data;
      if (coursesRes.success) courses = coursesRes.data;
      if (plansRes.success) plans = plansRes.data;
    } catch (err: any) {
      error = err.message || 'Failed to load settings';
    } finally {
      loading = false;
    }
  };

  onMount(fetchAllSettings);

  const showToast = (message: string, type: 'success' | 'error') => {
    toast = { message, type };
    setTimeout(() => toast = null, 3000);
  };

  const saveSettings = async () => {
    saving = true;
    try {
      const res = await api.put('/admin/settings', systemSettings);
      if (!res.success) throw new Error(res.error || 'Failed to save settings');
      showToast('Settings saved successfully', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      saving = false;
    }
  };

  const handleLogoUpload = (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        systemSettings.logoUrl = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const addCourse = async () => {
    if (!newCourse.name) return;
    addingCourse = true;
    try {
      const res = await api.post('/admin/courses', newCourse);
      if (!res.success) throw new Error(res.error || 'Failed to add course');
      courses = [...courses, res.data];
      newCourse = { name: '', description: '' };
      showToast('Course added', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      addingCourse = false;
    }
  };

  const deleteCourse = async (id: string) => {
    if (!confirm('Delete this course?')) return;
    try {
      const res = await api.delete(`/admin/courses/${id}`);
      if (!res.success) throw new Error(res.error || 'Failed to delete course');
      courses = courses.filter(c => c.id !== id);
      showToast('Course deleted', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const savePlans = async () => {
    saving = true;
    try {
      for (const plan of plans) {
        const res = await api.put(`/admin/plans/${plan.id}`, { price: Number(plan.price), weeklyLimits: Number(plan.weeklyLimits) });
        if (!res.success) throw new Error(res.error || 'Failed to update plans');
      }
      showToast('Plans updated successfully', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      saving = false;
    }
  };

  const changePassword = async (e: Event) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match', 'error');
      return;
    }
    saving = true;
    try {
      const res = await api.post('/auth/change-password', { 
        userId: auth.user?.id,
        currentPassword, // Backend doesn't verify this currently but sending it anyway
        newPassword
      });
      if (!res.success) throw new Error(res.error || 'Failed to change password');
      showToast('Password changed successfully', 'success');
      currentPassword = ''; newPassword = ''; confirmPassword = '';
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      saving = false;
    }
  };
</script>

<div class="max-w-5xl mx-auto py-8">
  <div class="mb-8 flex items-center justify-between">
    <div>
      <h1 class="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
        <Settings class="text-brand w-8 h-8" /> System Settings
      </h1>
      <p class="text-slate-500 mt-1">Manage global platform configurations and defaults.</p>
    </div>
    {#if toast}
      <div class="px-4 py-2 rounded-lg text-sm font-semibold text-white transition-opacity {toast.type === 'success' ? 'bg-emerald-500' : 'bg-red-500'}">
        {toast.message}
      </div>
    {/if}
  </div>
  
  <div class="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col md:flex-row min-h-[500px]">
    <!-- Sidebar -->
    <div class="w-full md:w-64 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/50 p-4">
      <nav class="space-y-1">
        <button onclick={() => activeTab = 'profile'} class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors {activeTab === 'profile' ? 'bg-brand/10 text-brand' : 'text-slate-600 hover:bg-slate-100'}">
          <Building2 size={18} /> Institute Profile
        </button>
        <button onclick={() => activeTab = 'academic'} class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors {activeTab === 'academic' ? 'bg-brand/10 text-brand' : 'text-slate-600 hover:bg-slate-100'}">
          <Clock size={18} /> Academic Defaults
        </button>
        <button onclick={() => activeTab = 'plans'} class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors {activeTab === 'plans' ? 'bg-brand/10 text-brand' : 'text-slate-600 hover:bg-slate-100'}">
          <BookOpen size={18} /> Plans & Courses
        </button>
        <button onclick={() => activeTab = 'security'} class="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors {activeTab === 'security' ? 'bg-brand/10 text-brand' : 'text-slate-600 hover:bg-slate-100'}">
          <ShieldCheck size={18} /> Security & Password
        </button>
      </nav>
    </div>

    <!-- Content Area -->
    <div class="flex-1 p-6 md:p-8">
      {#if loading}
        <div class="flex h-full items-center justify-center">
          <Loader2 class="w-8 h-8 animate-spin text-brand" />
        </div>
      {:else}
        
        {#if activeTab === 'profile' && systemSettings}
          <div class="max-w-xl animate-in fade-in slide-in-from-bottom-2 duration-300">
            <h2 class="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2 mb-6">Institute Profile</h2>
            
            <div class="mb-6 flex items-start gap-6">
              <div class="w-24 h-24 rounded-2xl bg-slate-100 border border-slate-200 shadow-sm overflow-hidden flex items-center justify-center shrink-0">
                {#if systemSettings.logoUrl}
                  <img src={systemSettings.logoUrl} alt="Logo" class="w-full h-full object-cover" />
                {:else}
                  <Building2 size={32} class="text-slate-400" />
                {/if}
              </div>
              <div class="flex-1">
                <label class="block text-sm font-semibold text-slate-700 mb-1">Upload Logo</label>
                <div class="flex items-center gap-2 mb-2">
                  <input type="file" accept="image/*" onchange={handleLogoUpload} class="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-brand/10 file:text-brand hover:file:bg-brand/20 transition-colors" />
                </div>
                <p class="text-xs text-slate-500">Recommended: Square PNG/JPG, max 2MB.</p>
              </div>
            </div>

            <div class="space-y-5">
              <div>
                <label class="block text-sm font-semibold text-slate-700 mb-1">Institute Name</label>
                <input type="text" bind:value={systemSettings.instituteName} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand focus:ring-1 focus:ring-brand outline-none" />
              </div>
              <div>
                <label class="block text-sm font-semibold text-slate-700 mb-1">Support Email</label>
                <input type="email" bind:value={systemSettings.supportEmail} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand focus:ring-1 focus:ring-brand outline-none" />
              </div>
              <div>
                <label class="block text-sm font-semibold text-slate-700 mb-1">Contact Number</label>
                <input type="text" bind:value={systemSettings.contactNumber} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand focus:ring-1 focus:ring-brand outline-none" />
              </div>
              <div>
                <label class="block text-sm font-semibold text-slate-700 mb-1">Default Base Timezone</label>
                <select bind:value={systemSettings.timezone} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand focus:ring-1 focus:ring-brand outline-none">
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">Eastern Time (US)</option>
                  <option value="Europe/London">London (UK)</option>
                  <option value="Asia/Dubai">Dubai (UAE)</option>
                  <option value="Asia/Karachi">Karachi (PK)</option>
                </select>
              </div>
              <button onclick={saveSettings} disabled={saving} class="mt-4 px-5 py-2.5 bg-brand text-white text-sm font-bold rounded-lg hover:bg-[#007060] transition-colors flex items-center gap-2">
                {#if saving}<Loader2 size={16} class="animate-spin" />{/if}
                <Save size={16} /> Save Profile Changes
              </button>
            </div>
          </div>
        {/if}

        {#if activeTab === 'academic' && systemSettings}
          <div class="max-w-xl animate-in fade-in slide-in-from-bottom-2 duration-300">
            <h2 class="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2 mb-6">Academic Defaults</h2>
            <div class="space-y-5">
              <div>
                <label class="block text-sm font-semibold text-slate-700 mb-1">Default Class Duration</label>
                <select bind:value={systemSettings.defaultClassDuration} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand focus:ring-1 focus:ring-brand outline-none">
                  <option value={30}>30 Minutes</option>
                  <option value={45}>45 Minutes</option>
                  <option value={60}>60 Minutes</option>
                  <option value={90}>90 Minutes</option>
                </select>
                <p class="text-xs text-slate-500 mt-1">Default duration when scheduling a new class.</p>
              </div>
              <div>
                <label class="block text-sm font-semibold text-slate-700 mb-1">Auto-Attendance Threshold</label>
                <div class="flex items-center gap-2">
                  <input type="number" bind:value={systemSettings.autoAttendanceThreshold} class="w-24 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand focus:ring-1 focus:ring-brand outline-none" />
                  <span class="text-sm text-slate-600 font-medium">minutes</span>
                </div>
                <p class="text-xs text-slate-500 mt-1">Mark student absent if they join after this threshold.</p>
              </div>
              <button onclick={saveSettings} disabled={saving} class="mt-4 px-5 py-2.5 bg-brand text-white text-sm font-bold rounded-lg hover:bg-[#007060] transition-colors flex items-center gap-2">
                {#if saving}<Loader2 size={16} class="animate-spin" />{/if}
                <Save size={16} /> Save Academic Defaults
              </button>
            </div>
          </div>
        {/if}

        {#if activeTab === 'plans'}
          <div class="animate-in fade-in slide-in-from-bottom-2 duration-300 grid grid-cols-1 lg:grid-cols-2 gap-8">
            <!-- Subscription Plans -->
            <div>
              <h2 class="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2 mb-6">Subscription Plans</h2>
              <div class="space-y-4">
                {#each plans as plan}
                  <div class="p-4 border border-slate-200 rounded-xl bg-slate-50 relative">
                    <h4 class="font-bold text-slate-900 uppercase text-xs tracking-wider mb-3">{plan.tier} Tier</h4>
                    <div class="flex gap-4">
                      <div class="flex-1">
                        <label class="block text-xs font-bold text-slate-600 mb-1">Price / Month ($)</label>
                        <input type="number" bind:value={plan.price} class="w-full px-2 py-1.5 border border-slate-300 rounded text-sm focus:border-brand outline-none" />
                      </div>
                      <div class="flex-1">
                        <label class="block text-xs font-bold text-slate-600 mb-1">Classes / Week</label>
                        <input type="number" bind:value={plan.weeklyLimits} class="w-full px-2 py-1.5 border border-slate-300 rounded text-sm focus:border-brand outline-none" />
                      </div>
                    </div>
                  </div>
                {/each}
                <button onclick={savePlans} disabled={saving} class="w-full px-4 py-2.5 bg-brand text-white text-sm font-bold rounded-lg hover:bg-[#007060] transition-colors flex items-center justify-center gap-2">
                  {#if saving}<Loader2 size={16} class="animate-spin" />{/if}
                  <Save size={16} /> Save Pricing Tiers
                </button>
              </div>
            </div>

            <!-- Courses -->
            <div>
              <h2 class="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2 mb-6">Active Courses</h2>
              <div class="space-y-2 mb-4">
                {#each courses as course}
                  <div class="flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:bg-slate-50">
                    <div>
                      <div class="font-bold text-sm text-slate-900">{course.name}</div>
                      {#if course.description}<div class="text-xs text-slate-500">{course.description}</div>{/if}
                    </div>
                    <button onclick={() => deleteCourse(course.id)} class="text-slate-400 hover:text-red-600 p-1 rounded-md hover:bg-red-50">
                      <Trash2 size={16} />
                    </button>
                  </div>
                {:else}
                  <div class="text-sm text-slate-500 text-center py-4 italic">No courses added yet.</div>
                {/each}
              </div>
              <div class="border border-slate-200 rounded-xl p-4 bg-slate-50">
                <h4 class="font-bold text-slate-700 text-xs uppercase mb-2">Add New Course</h4>
                <div class="space-y-3">
                  <input type="text" bind:value={newCourse.name} placeholder="Course Name (e.g. Arabic 101)" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand outline-none" />
                  <input type="text" bind:value={newCourse.description} placeholder="Short Description" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand outline-none" />
                  <button onclick={addCourse} disabled={addingCourse} class="w-full px-4 py-2 bg-slate-900 text-white text-sm font-bold rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2">
                    {#if addingCourse}<Loader2 size={16} class="animate-spin" />{/if}
                    <Plus size={16} /> Create Course
                  </button>
                </div>
              </div>
            </div>
          </div>
        {/if}

        {#if activeTab === 'security'}
          <div class="max-w-xl animate-in fade-in slide-in-from-bottom-2 duration-300">
            <h2 class="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2 mb-6">Security & Password</h2>
            <form onsubmit={changePassword} class="space-y-5">
              <div>
                <label class="block text-sm font-semibold text-slate-700 mb-1">Current Password</label>
                <input type="password" required bind:value={currentPassword} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand focus:ring-1 focus:ring-brand outline-none" />
              </div>
              <div>
                <label class="block text-sm font-semibold text-slate-700 mb-1">New Password</label>
                <input type="password" required bind:value={newPassword} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand focus:ring-1 focus:ring-brand outline-none" />
              </div>
              <div>
                <label class="block text-sm font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <input type="password" required bind:value={confirmPassword} class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:border-brand focus:ring-1 focus:ring-brand outline-none" />
              </div>
              <button type="submit" disabled={saving} class="mt-4 px-5 py-2.5 bg-slate-900 text-white text-sm font-bold rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-2">
                {#if saving}<Loader2 size={16} class="animate-spin" />{/if}
                <ShieldCheck size={16} /> Update Password
              </button>
            </form>
          </div>
        {/if}

      {/if}
    </div>
  </div>
</div>
