import { useState, useEffect, useRef } from 'react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Panel } from './ui/Panel';
import { PageHeader } from './PageHeader';
import { Icon } from './ui/Icon';
import { useAuth } from '../lib/auth';
import { env } from '../lib/env';
import { RatingsSection } from './RatingsSection';

// AI Provider and Model configurations
const AI_PROVIDERS = {
	gemini: {
		name: 'Google Gemini',
		models: [
			{ id: 'gemini-2.0-flash', name: 'Gemini 2.0 Flash' },
			{ id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
			{ id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
			{ id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash Lite' },
		],
	},
	openrouter: {
		name: 'OpenRouter',
		models: [
			{ id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
			{ id: 'gpt-4o', name: 'GPT-4o' },
			{ id: 'claude-3-haiku', name: 'Claude 3 Haiku' },
			{ id: 'llama-3.1-70b', name: 'Llama 3.1 70B' },
			{ id: 'gpt-oss-120b', name: 'GPT OSS 120B' },
		],
	},
	openai: {
		name: 'OpenAI',
		models: [
			{ id: 'gpt-4o', name: 'GPT-4o' },
			{ id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
			{ id: 'gpt-4-turbo', name: 'GPT-4 Turbo' },
			{ id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo' },
		],
	},
	chutes: {
		name: 'Chutes.ai',
		models: [
			{ id: 'deepseek-ai/DeepSeek-R1', name: 'DeepSeek-R1' },
			{ id: 'zai-org/GLM-4.6-FP8', name: 'GLM 4.6 FP8' },
			{ id: 'deepseek-ai/DeepSeek-V3', name: 'DeepSeek-V3' },
			{
				id: 'meta-llama/Llama-3.3-70B-Instruct',
				name: 'Llama 3.3 70B Instruct',
			},
		],
	},
} as const;

type AiProvider = keyof typeof AI_PROVIDERS;

interface AiConfiguration {
	id?: number;
	provider: AiProvider;
	modelName: string;
	apiKey: string;
	hasApiKey?: boolean;
	isActive: boolean;
}

export function ProfilePage() {
	const { user, isAuthenticated, loading, revalidated, logout } = useAuth();
	const [isHydrated, setIsHydrated] = useState(false);
	const [isSigningOut, setIsSigningOut] = useState(false);
	const [hasAttemptedAuth, setHasAttemptedAuth] = useState(false);

	const [isEditing, setIsEditing] = useState(false);
	const [editedUsername, setEditedUsername] = useState(user?.username || '');
	const [editedEmail, setEditedEmail] = useState(user?.email || '');

	// AI Configuration state
	const [configurations, setConfigurations] = useState<AiConfiguration[]>([]);
	// The form waits for the saved rows, or it could not show a picked
	// provider's saved key.
	const [configsStatus, setConfigsStatus] = useState<
		'loading' | 'ready' | 'error'
	>('loading');
	const [loadAttempt, setLoadAttempt] = useState(0);
	const [selectedProvider, setSelectedProvider] =
		useState<AiProvider>('gemini');
	const [selectedModel, setSelectedModel] = useState<string>(
		AI_PROVIDERS.gemini.models[0].id
	);
	const [apiKey, setApiKey] = useState('');
	const [showApiKey, setShowApiKey] = useState(false);
	const [configStatus, setConfigStatus] = useState<
		'saved' | 'saving' | 'error' | null
	>(null);
	// Counts key changes, so that a late key cannot overwrite a newer one.
	const latestKey = useRef(0);
	// Whose settings the form holds, so that a save that finishes after an
	// account change leaves the new account's form alone.
	const formOwner = useRef<string | undefined>(undefined);

	/** The saved rows, or null if they could not be loaded. */
	const fetchConfigurations = async (): Promise<AiConfiguration[] | null> => {
		try {
			const response = await fetch(`${env.PUBLIC_API_URL}/ai-config`, {
				headers: {
					'Content-Type': 'application/json',
				},
				credentials: 'include',
			});

			if (!response.ok) return null;
			const data = await response.json();
			return data.configurations || [];
		} catch (_error) {
			return null;
		}
	};

	// Show a provider in the form, filled from its saved row if there is one.
	const showConfig = async (provider: AiProvider, saved?: AiConfiguration) => {
		const load = ++latestKey.current;
		const models = AI_PROVIDERS[provider].models;
		const model = models.find(m => m.id === saved?.modelName) ?? models[0];
		setSelectedProvider(provider);
		setSelectedModel(model.id);
		// Stays empty, with Save disabled, until the right key has loaded.
		setApiKey('');
		if (!saved?.id) return;

		try {
			const response = await fetch(
				`${env.PUBLIC_API_URL}/ai-config/${saved.id}/full`,
				{
					headers: {
						'Content-Type': 'application/json',
					},
					credentials: 'include',
				}
			);
			if (!response.ok) return;
			const fullConfig = await response.json();
			if (load === latestKey.current) setApiKey(fullConfig.apiKey || '');
		} catch (_error) {
			// Error loading config - leave the key empty
		}
	};

	// Once signed in, load the saved rows and show the active one. Keyed on the
	// user, so another account never sees or saves the last one's key, and
	// started over when Back restores the page and the session is checked again.
	const userId = isAuthenticated && revalidated ? user?.id : undefined;
	useEffect(() => {
		if (!userId) return;
		formOwner.current = userId;
		let current = true;
		void fetchConfigurations().then(rows => {
			// Not if the user signed out, changed or is checked again meanwhile.
			if (!current) return;
			if (!rows) {
				setConfigsStatus('error');
				return;
			}
			setConfigurations(rows);
			setConfigsStatus('ready');
			const saved = rows.find(row => row.isActive) ?? rows[0];
			if (saved) void showConfig(saved.provider, saved);
		});
		return () => {
			// Drop any pending load and put the form back to how it started.
			current = false;
			formOwner.current = undefined;
			latestKey.current += 1;
			setConfigurations([]);
			setConfigsStatus('loading');
			setSelectedProvider('gemini');
			setSelectedModel(AI_PROVIDERS.gemini.models[0].id);
			setApiKey('');
			setShowApiKey(false);
			setConfigStatus(null);
		};
	}, [userId, loadAttempt]);

	// Hide a finished save's message after a while. The timer ends with the
	// message, so it cannot unlock the form during a later save.
	useEffect(() => {
		if (configStatus !== 'saved' && configStatus !== 'error') return;
		const timer = setTimeout(() => setConfigStatus(null), 3000);
		return () => clearTimeout(timer);
	}, [configStatus]);

	useEffect(() => {
		if (!loading) {
			setHasAttemptedAuth(true);
		}
	}, [loading]);

	useEffect(() => {
		setIsHydrated(true);
	}, []);

	const hasUser = isAuthenticated && !!user;
	const isAuthReady = !loading && (hasAttemptedAuth || hasUser);
	const showAuthLoading = loading || (!hasUser && !hasAttemptedAuth);

	if (showAuthLoading) {
		return (
			<div
				className='min-h-screen bg-ink-900 flex items-center justify-center'
				data-testid='profile-page'
				data-hydrated={isHydrated ? 'true' : 'false'}
				data-auth-ready='false'
			>
				<div className='text-center text-ivory-dim'>Loading profile...</div>
			</div>
		);
	}

	// Signed out here and on the way home: don't flash "Access Denied".
	if (!hasUser && isSigningOut) return null;

	if (!hasUser) {
		return (
			<div
				className='min-h-screen bg-ink-900 flex items-center justify-center'
				data-testid='profile-page'
				data-hydrated={isHydrated ? 'true' : 'false'}
				data-auth-ready={isAuthReady ? 'true' : 'false'}
			>
				<div className='text-center'>
					<h1 className='text-3xl font-bold text-ivory mb-4'>Access Denied</h1>
					<p className='text-ivory-dim mb-6'>
						Please log in to view your profile.
					</p>
					<Button
						onClick={() => (window.location.href = '/login')}
						className='bg-brass text-ink-900 hover:bg-brass-bright font-medium'
					>
						Go to Login
					</Button>
				</div>
			</div>
		);
	}

	const handleLogout = async () => {
		setIsSigningOut(true);
		const result = await logout();
		if (result.success) {
			window.location.replace('/');
			return;
		}
		setIsSigningOut(false);
		alert('Failed to sign out. Please try again.');
	};

	const handleSave = () => {
		// TODO: Implement profile update API call
		setIsEditing(false);
	};

	const handleApiConfigSave = async () => {
		if (!selectedProvider || !selectedModel || !apiKey.trim()) {
			return;
		}

		try {
			setConfigStatus('saving');

			const response = await fetch(`${env.PUBLIC_API_URL}/ai-config`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
				},
				credentials: 'include',
				body: JSON.stringify({
					provider: selectedProvider,
					modelName: selectedModel,
					apiKey: apiKey,
					isActive: true,
				}),
			});

			if (formOwner.current !== userId) return;

			if (response.ok) {
				// The form stays locked until the new rows are in: picking a
				// provider from the old ones could undo this save.
				const rows = await fetchConfigurations();
				if (formOwner.current !== userId) return;
				if (!rows) {
					setConfigStatus(null);
					setConfigsStatus('error');
					return;
				}
				setConfigurations(rows);
				setConfigStatus('saved');
			} else {
				await response.text();

				if (response.status === 401) {
					alert('Authentication failed. Please log in again.');
					window.location.href = '/login';
					return;
				}

				setConfigStatus('error');
			}
		} catch {
			if (formOwner.current !== userId) return;
			setConfigStatus('error');
		}
	};

	const handleCancel = () => {
		setEditedUsername(user.username);
		setEditedEmail(user.email);
		setIsEditing(false);
	};

	const formatDate = (value: string | Date | null | undefined) => {
		if (value == null || value === '') return '—';
		const date = value instanceof Date ? value : new Date(value);
		if (Number.isNaN(date.getTime())) return '—';
		return date.toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric',
		});
	};

	return (
		<div
			className='min-h-screen bg-ink-900'
			data-testid='profile-page'
			data-hydrated={isHydrated ? 'true' : 'false'}
			data-auth-ready={isAuthReady ? 'true' : 'false'}
			data-authenticated={hasUser ? 'true' : 'false'}
		>
			<div className='mx-auto max-w-4xl px-6 py-12'>
				<div className='mb-10 flex items-center justify-between gap-4'>
					<PageHeader eyebrow='Account' title='Profile' className='mb-0' />
					<Button
						variant='ghost'
						size='icon'
						onClick={handleLogout}
						disabled={isSigningOut}
						aria-label='Sign Out'
						title='Sign Out'
						className='size-11 shrink-0 rounded-lg border border-line'
					>
						<Icon name='signOut' />
					</Button>
				</div>

				{/* Profile Info Panel */}
				<Panel className='p-8 mb-6'>
					{/* Avatar Section */}
					<div className='text-center mb-8'>
						<div className='w-24 h-24 bg-brass text-ink-900 rounded-full flex items-center justify-center text-3xl font-bold mx-auto mb-4'>
							{user.username.charAt(0).toUpperCase()}
						</div>
						<div className='flex items-center justify-center gap-2 text-ivory-dim'>
							<span className='text-sm'>Member Since</span>
							<span className='text-ivory font-mono'>
								{formatDate(user.createdAt)}
							</span>
						</div>
					</div>

					{/* Profile Information */}
					<div className='space-y-6'>
						<div className='grid grid-cols-1 md:grid-cols-2 gap-6'>
							{/* Username Field */}
							<div>
								<label className='block text-sm font-medium text-ivory mb-2'>
									Username
								</label>
								{isEditing ? (
									<Input
										value={editedUsername}
										onChange={e => setEditedUsername(e.target.value)}
										placeholder='Enter username'
									/>
								) : (
									<Input
										value={user.username}
										disabled
										className='bg-ink-600 border-line text-ivory'
									/>
								)}
							</div>

							{/* Email Field */}
							<div>
								<label className='block text-sm font-medium text-ivory mb-2'>
									Email
								</label>
								{isEditing ? (
									<Input
										type='email'
										value={editedEmail}
										onChange={e => setEditedEmail(e.target.value)}
										placeholder='Enter email'
									/>
								) : (
									<Input
										type='email'
										value={user.email}
										disabled
										className='bg-ink-600 border-line text-ivory'
									/>
								)}
							</div>
						</div>
					</div>

					{/* Action Buttons */}
					<div className='flex flex-col sm:flex-row gap-4 mt-8 pt-6 border-t border-line'>
						{isEditing ? (
							<>
								<Button
									onClick={handleSave}
									className='bg-brass text-ink-900 hover:bg-brass-bright font-medium flex-1'
								>
									Save Changes
								</Button>
								<Button
									variant='outline'
									onClick={handleCancel}
									className='flex-1'
								>
									Cancel
								</Button>
							</>
						) : (
							<>
								<Button
									onClick={() => setIsEditing(true)}
									className='bg-brass text-ink-900 hover:bg-brass-bright font-medium flex-1'
								>
									Edit Profile
								</Button>
								<Button
									variant='outline'
									onClick={() => (window.location.href = '/')}
									className='flex-1'
								>
									Back to Home
								</Button>
							</>
						)}
					</div>
				</Panel>

				{/* AI Configuration Panel */}
				<Panel className='p-8 mb-6'>
					<h3 className='text-lg font-semibold text-ivory mb-4'>
						AI Configuration
					</h3>

					{/* Add Configuration */}
					<Panel raised className='mb-6 p-4'>
						{configsStatus === 'error' ? (
							<div
								role='alert'
								className='flex items-center justify-between gap-4'
							>
								<p className='text-sm text-destructive'>
									Couldn’t load your saved settings.
								</p>
								<Button
									variant='outline'
									size='sm'
									onClick={() => setLoadAttempt(attempt => attempt + 1)}
								>
									Retry
								</Button>
							</div>
						) : (
							<fieldset
								disabled={
									configsStatus !== 'ready' || configStatus === 'saving'
								}
								className='min-w-0'
							>
								<h4 className='text-base font-medium text-ivory mb-3'>
									Add New Configuration
								</h4>

								<div className='grid grid-cols-1 md:grid-cols-2 gap-4 mb-4'>
									{/* Provider Selection */}
									<div>
										<label className='block text-sm font-medium text-ivory mb-2'>
											Provider
										</label>
										<select
											aria-label='Provider'
											value={selectedProvider}
											onChange={e => {
												const provider = e.target.value as AiProvider;
												const rows = configurations.filter(
													row => row.provider === provider
												);
												void showConfig(
													provider,
													rows.find(row => row.isActive) ?? rows.at(-1)
												);
											}}
											className='w-full p-2 bg-ink-600 border border-line rounded-md text-ivory'
										>
											{Object.entries(AI_PROVIDERS).map(([key, provider]) => (
												<option key={key} value={key}>
													{provider.name}
												</option>
											))}
										</select>
									</div>

									{/* Model Selection */}
									<div>
										<label className='block text-sm font-medium text-ivory mb-2'>
											Model
										</label>
										<select
											aria-label='Model'
											value={selectedModel}
											onChange={e => setSelectedModel(e.target.value)}
											className='w-full p-2 bg-ink-600 border border-line rounded-md text-ivory'
										>
											{AI_PROVIDERS[selectedProvider].models.map(model => (
												<option key={model.id} value={model.id}>
													{model.name}
												</option>
											))}
										</select>
									</div>
								</div>

								{/* API Key Input */}
								<div className='mb-4'>
									<label className='block text-sm font-medium text-ivory mb-2'>
										API Key
									</label>
									<div className='flex gap-2'>
										<div className='flex-1'>
											<Input
												type={showApiKey ? 'text' : 'password'}
												value={apiKey}
												onChange={e => {
													// Typing wins over a saved key still loading.
													latestKey.current += 1;
													setApiKey(e.target.value);
												}}
												placeholder='Enter your API key'
												className='font-mono text-sm'
											/>
										</div>
										<Button
											variant='outline'
											size='sm'
											onClick={() => setShowApiKey(!showApiKey)}
											className='px-3'
										>
											{showApiKey ? '🙈' : '👁️'}
										</Button>
									</div>
								</div>

								{/* Save Configuration */}
								<div className='flex gap-2'>
									<Button
										onClick={handleApiConfigSave}
										disabled={
											!selectedProvider ||
											!selectedModel ||
											!apiKey.trim() ||
											configStatus === 'saving'
										}
										className='bg-brass text-ink-900 hover:bg-brass-bright font-medium'
										size='sm'
									>
										{configStatus === 'saving'
											? 'Saving...'
											: 'Save Configuration'}
									</Button>
								</div>

								{configStatus === 'saved' && (
									<p className='text-sm text-jungle mt-2'>
										✓ Configuration saved successfully
									</p>
								)}
								{configStatus === 'error' && (
									<p className='text-sm text-destructive mt-2'>
										✗ Failed to save configuration
									</p>
								)}
							</fieldset>
						)}
					</Panel>
				</Panel>

				{/* Ratings Panel */}
				<Panel className='p-8'>
					<RatingsSection />
				</Panel>
			</div>
		</div>
	);
}

export default ProfilePage;
