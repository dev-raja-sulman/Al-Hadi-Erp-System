<script lang="ts">
	import { auth } from '$lib/auth.svelte';
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Loader2, Lock, User } from 'lucide-svelte';
	import { goto } from '$app/navigation';

	let admin = $state('');
	let password = $state('');
	let isLoading = $state(false);
	let errorMsg = $state('');

	async function handleLogin(e: Event) {
		e.preventDefault();
		isLoading = true;
		errorMsg = '';

		const result = await auth.login(admin, password);
		
		if (!result.success) {
			errorMsg = result.message || 'Invalid credentials';
		} else if (result.requirePasswordChange) {
			goto(`/change-password?userId=${result.userId}`);
		} else {
			goto('/admin');
		}
		
		isLoading = false;
	}
</script>

<div class="flex min-h-[80vh] items-center justify-center p-4">
	<Card.Root class="w-full max-w-md border-primary/10 bg-card/50 backdrop-blur-xl">
		<Card.Header class="space-y-1 text-center">
			<div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
				<Lock class="h-6 w-6" />
			</div>
			<Card.Title class="text-2xl font-bold">Admin Login</Card.Title>
			<Card.Description>Enter your credentials to access the portal</Card.Description>
		</Card.Header>
		<Card.Content>
			<form onsubmit={handleLogin} class="space-y-4">
				<div class="space-y-2">
					<label for="admin" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
						Username
					</label>
					<div class="relative">
						<User class="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
						<input
							id="admin"
							type="text"
							placeholder="admin"
							bind:value={admin}
							required
							class="flex h-10 w-full rounded-md border border-input bg-background px-9 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
						/>
					</div>
				</div>
				<div class="space-y-2">
					<label for="password" class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
						Password
					</label>
					<div class="relative">
						<Lock class="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
						<input
							id="password"
							type="password"
							placeholder="••••••••"
							bind:value={password}
							required
							class="flex h-10 w-full rounded-md border border-input bg-background px-9 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
						/>
					</div>
				</div>

				{#if errorMsg}
					<p class="text-center text-sm font-medium text-destructive">{errorMsg}</p>
				{/if}

				<Button type="submit" class="w-full" disabled={isLoading}>
					{#if isLoading}
						<Loader2 class="mr-2 h-4 w-4 animate-spin" />
						Logging in...
					{:else}
						Login to Portal
					{/if}
				</Button>
			</form>
		</Card.Content>
	</Card.Root>
</div>
