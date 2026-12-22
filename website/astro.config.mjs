// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// The site is served as a GitHub Pages project page: https://ilpersi.github.io/Popmundo-Utils/
// https://docs.astro.build/en/guides/deploy/github/
export default defineConfig({
	site: 'https://ilpersi.github.io',
	base: '/Popmundo-Utils',
	trailingSlash: 'always',
	integrations: [
		starlight({
			title: 'Popmundo Utils',
			description: 'User guide for the Popmundo Utils browser extension.',
			logo: { light: './src/assets/logo-light.png', dark: './src/assets/logo.png', alt: 'Popmundo Utils' },
			favicon: '/favicon.png',
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/ilpersi/Popmundo-Utils' }],
			// English is the root locale and the source of truth. One folder per other language,
			// matching the extension's _locales folders (pt_BR, tr).
			defaultLocale: 'root',
			locales: {
				root: { label: 'English', lang: 'en' },
				'pt-br': { label: 'Português (Brasil)', lang: 'pt-BR' },
				tr: { label: 'Türkçe', lang: 'tr' },
			},
			sidebar: [
				{
					label: 'Introduction',
					translations: { 'pt-BR': 'Introdução', tr: 'Giriş' },
					items: [{ slug: 'introduction' }],
				},
				{
					label: 'Features',
					translations: { 'pt-BR': 'Funcionalidades', tr: 'Özellikler' },
					items: [
						{ slug: 'features/options-page' },
						{ slug: 'features/autograph-collector' },
						{ slug: 'features/call-all-friends' },
						{ slug: 'features/enhanced-links' },
						{ slug: 'features/mass-interact' },
						{ slug: 'features/misc-options' },
						{ slug: 'features/popup-options' },
						{ slug: 'features/reminders' },
						{ slug: 'features/tour-bus-helper' },
						{ slug: 'features/tv-appearances' },
						{ slug: 'features/always-on' },
					],
				},
				{
					label: 'Developer',
					translations: { 'pt-BR': 'Desenvolvedor', tr: 'Geliştirici' },
					items: [{ slug: 'developer/developer-mode' }, { slug: 'developer/developer-options' }],
				},
			],
		}),
	],
});
