<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	onMount(() => {
		// Automatically redirect to login
		goto('/login');
	});
</script>

<div class="flex h-[80vh] items-center justify-center">
	<p class="text-muted-foreground animate-pulse">Redirecting to Management Console...</p>
</div>
