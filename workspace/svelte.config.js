// 山野集团购 SvelteKit 工程配置（workspace）
import adapter from '@sveltejs/adapter-auto';

const config = {
  kit: {
    adapter: adapter(),
    alias: { '$lib': 'src/lib' }
  }
};

export default config;
