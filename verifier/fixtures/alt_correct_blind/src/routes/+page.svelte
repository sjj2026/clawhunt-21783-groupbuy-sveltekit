<script>
  import { formatYuan } from '$lib/format.js';
  import ProductCard from '$lib/components/ProductCard.svelte';

  let { data } = $props();
</script>

<h1>山野集 · 团购集单与库存锁定工作台</h1>
<p class="promo-note">单笔商品小计满 {formatYuan(data.promo.thresholdFen)} 立减 {formatYuan(data.promo.offFen)}</p>

{#if data.items.length === 0}
  <p class="empty-state">当前暂无可售商品</p>
{/if}

<ul class="catalog-list">
  {#each data.items as item (item.id)}
    <ProductCard {item} {formatYuan} />
  {/each}
</ul>
