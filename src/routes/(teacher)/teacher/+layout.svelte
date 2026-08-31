<script lang="ts">
  import { page } from '$app/stores';
  import { BookOpen, Users, CalendarDays, Video } from 'lucide-svelte';
</script>

<div class="flex h-screen w-full bg-slate-50">
  <!-- Sidebar -->
  <aside class="w-64 border-r bg-white p-4 hidden md:block">
    <div class="flex items-center gap-2 font-bold text-xl mb-8">
      <Video class="h-6 w-6 text-blue-600" />
      <span>Teacher Portal</span>
    </div>

    <nav class="space-y-2">
      <a href="/teacher" class="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-slate-100 {$page.url.pathname === '/teacher' ? 'bg-slate-100 font-semibold' : ''}">
        <CalendarDays class="h-5 w-5" /> Schedule
      </a>
      <a href="/teacher/students" class="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-slate-100 {$page.url.pathname.includes('/students') ? 'bg-slate-100 font-semibold' : ''}">
        <Users class="h-5 w-5" /> My Students
      </a>
      <a href="/teacher/classes" class="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-slate-100 {$page.url.pathname.includes('/classes') ? 'bg-slate-100 font-semibold' : ''}">
        <BookOpen class="h-5 w-5" /> Past Classes
      </a>
    </nav>
  </aside>

  <!-- Main Content -->
  <main class="flex-1 flex flex-col overflow-hidden">
    <header class="h-16 border-b bg-white flex items-center justify-between px-6">
      <h1 class="text-lg font-semibold">Teacher Dashboard</h1>
      <div class="flex items-center gap-4">
        <span class="text-sm text-slate-500">Dr. Smith</span>
        <div class="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center font-bold text-blue-600">
          S
        </div>
      </div>
    </header>

    <div class="flex-1 overflow-auto p-6">
      <slot />
    </div>
  </main>
</div>
