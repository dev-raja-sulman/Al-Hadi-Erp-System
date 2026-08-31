<script lang="ts">
  import { page } from '$app/stores';
  import { GraduationCap, PlaySquare, Calendar } from 'lucide-svelte';
</script>

<div class="flex h-screen w-full bg-gray-50">
  <!-- Sidebar -->
  <aside class="w-64 border-r bg-white p-4 hidden md:block">
    <div class="flex items-center gap-2 font-bold text-xl mb-8">
      <GraduationCap class="h-6 w-6 text-indigo-600" />
      <span>Student Portal</span>
    </div>

    <nav class="space-y-2">
      <a href="/student" class="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-gray-100 {$page.url.pathname === '/student' ? 'bg-gray-100 font-semibold' : ''}">
        <Calendar class="h-5 w-5" /> Upcoming Classes
      </a>
      <a href="/student/archive" class="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-gray-100 {$page.url.pathname.includes('/archive') ? 'bg-gray-100 font-semibold' : ''}">
        <PlaySquare class="h-5 w-5" /> Recordings
      </a>
    </nav>
  </aside>

  <!-- Main Content -->
  <main class="flex-1 flex flex-col overflow-hidden">
    <header class="h-16 border-b bg-white flex items-center justify-between px-6">
      <h1 class="text-lg font-semibold">Student Dashboard</h1>
      <div class="flex items-center gap-4">
        <span class="text-sm text-gray-500">John Doe</span>
        <div class="h-8 w-8 rounded-full bg-indigo-100 flex items-center justify-center font-bold text-indigo-600">
          JD
        </div>
      </div>
    </header>

    <div class="flex-1 overflow-auto p-6">
      <slot />
    </div>
  </main>
</div>
